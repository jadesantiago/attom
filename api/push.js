/*
 * Attom push scheduling. Notifications have to reach the phone while the app is closed, and a
 * browser cannot wake itself at a set time, so each reminder is handed to Upstash QStash with a
 * "not before" time. At that minute QStash calls /api/push-send, which sends the Web Push.
 *
 * The server never sees what a reminder says: the client encrypts title/body with a key that
 * lives only on the device (IndexedDB, shared with the service worker) and sends { iv, ct }.
 *
 *   GET                       -> { configured, publicKey }
 *   POST { action: 'schedule', sub, items: [{ key, at, iv, ct }] } -> { ids: { key: messageId } }
 *   POST { action: 'cancel', ids: [messageId] }                    -> { ok }
 */
import { Client } from '@upstash/qstash';
import { authConfigured, verifyToken } from './_auth.js';

// The Upstash integration may add a custom prefix (MYAPP_QSTASH_TOKEN): accept either form
const env = name => process.env[name] || Object.entries(process.env).find(([k]) => k.endsWith('_' + name))?.[1];

const PUSH_HOSTS = /(^|\.)(fcm\.googleapis\.com|push\.services\.mozilla\.com|push\.apple\.com|notify\.windows\.com)$/;
const MAX_ITEMS = 80;
const HORIZON = 8 * 86400000; // nothing further than 8 days out

const configured = () => !!(env('QSTASH_TOKEN') && process.env.VAPID_PUBLIC_KEY && process.env.VAPID_PRIVATE_KEY);
const qstash = () => new Client({ token: env('QSTASH_TOKEN'), baseUrl: env('QSTASH_URL') || undefined });

function validSub(sub) {
  try {
    const u = new URL(sub.endpoint);
    return u.protocol === 'https:' && PUSH_HOSTS.test(u.hostname)
      && typeof sub.keys?.p256dh === 'string' && typeof sub.keys?.auth === 'string';
  } catch (e) { return false; }
}

export default async function handler(req, res) {
  res.setHeader('Cache-Control', 'no-store');
  // Delivery history of one scheduled reminder (ids are unguessable and logs carry no content)
  const status = req.method === 'GET' && String((req.query && req.query.status) || '');
  if (status && configured()) {
    if (!/^msg_[A-Za-z0-9]{10,80}$/.test(status)) return res.status(400).json({ error: 'bad-id' });
    try {
      const q = qstash();
      const [a, m] = await Promise.all([
        q.logs({ messageIds: [status] }).catch(() => ({ logs: [] })),
        q.messages.get(status).catch(() => null)
      ]);
      const parse = b => { if (!b) return null; try { return JSON.parse(b); } catch (e) { try { return JSON.parse(Buffer.from(b, 'base64').toString('utf8')); } catch (x) { return null; } } };
      const logs = (a.logs || []).map(l => { const b = parse(l.responseBody); return { state: l.state, time: l.time, error: l.error, status: l.responseStatus, gone: !!(b && b.gone), pushStatus: b && b.status }; });
      return res.status(200).json({ pending: m ? { notBefore: m.notBefore } : null, logs });
    } catch (e) { return res.status(502).json({ error: 'qstash' }); }
  }
  if (req.method === 'GET') return res.status(200).json({ configured: configured(), publicKey: process.env.VAPID_PUBLIC_KEY || null });
  if (req.method !== 'POST') { res.setHeader('Allow', 'GET, POST'); return res.status(405).json({ error: 'method' }); }
  if (!configured()) return res.status(503).json({ error: 'not-configured' });
  if (authConfigured() && !verifyToken(req)) return res.status(401).json({ error: 'login' }); // only the signed-in app may schedule

  const body = typeof req.body === 'string' ? JSON.parse(req.body || '{}') : (req.body || {});
  const q = qstash();

  try {
    if (body.action === 'cancel') {
      const ids = (Array.isArray(body.ids) ? body.ids : []).filter(x => typeof x === 'string').slice(0, MAX_ITEMS);
      await Promise.all(ids.map(id => q.messages.delete(id).catch(() => {}))); // already sent or gone: fine
      return res.status(200).json({ ok: true });
    }

    if (body.action === 'schedule') {
      const sub = body.sub;
      if (!sub || !validSub(sub)) return res.status(400).json({ error: 'bad-sub' });
      const now = Date.now();
      const items = (Array.isArray(body.items) ? body.items : []).slice(0, MAX_ITEMS).filter(it =>
        it && typeof it.key === 'string' && it.key.length < 120 && Number.isFinite(it.at)
        && it.at < now + HORIZON && typeof it.iv === 'string' && it.iv.length < 40
        && typeof it.ct === 'string' && it.ct.length < 4000);
      const host = req.headers['x-forwarded-host'] || req.headers.host;
      const url = `https://${host}/api/push-send`;
      const ids = {};
      await Promise.all(items.map(async it => {
        try {
          const r = await q.publishJSON({
            url, retries: 2,
            notBefore: Math.max(Math.floor(now / 1000), Math.floor(it.at / 1000)),
            body: { sub: { endpoint: sub.endpoint, keys: { p256dh: sub.keys.p256dh, auth: sub.keys.auth } }, iv: it.iv, ct: it.ct, key: it.key, at: it.at }
          });
          ids[it.key] = r.messageId;
        } catch (e) { console.error('publish', e && e.message); }
      }));
      return res.status(200).json({ ids });
    }

    return res.status(400).json({ error: 'bad-action' });
  } catch (e) {
    console.error(e);
    return res.status(500).json({ error: 'server' });
  }
}
