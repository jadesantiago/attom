/*
 * Called by Upstash QStash at the reminder's time (see api/push.js). Checks QStash's signature,
 * then sends the still-encrypted reminder to the device as a Web Push.
 */
import { Receiver } from '@upstash/qstash';
import * as webpush from 'web-push';

// The Upstash integration may add a custom prefix (MYAPP_QSTASH_TOKEN): accept either form
const env = name => process.env[name] || Object.entries(process.env).find(([k]) => k.endsWith('_' + name))?.[1];

// Read the stream directly: touching req.body would make Vercel parse (and consume) it first,
// and the signature has to be checked against the exact bytes QStash sent.
async function rawBody(req) {
  const chunks = [];
  for await (const c of req) chunks.push(typeof c === 'string' ? Buffer.from(c) : c);
  return Buffer.concat(chunks).toString('utf8');
}

export const config = { api: { bodyParser: false } };

export default async function handler(req, res) {
  if (req.method !== 'POST') return res.status(405).end();
  const cur = env('QSTASH_CURRENT_SIGNING_KEY'), next = env('QSTASH_NEXT_SIGNING_KEY');
  const { VAPID_PUBLIC_KEY: pub, VAPID_PRIVATE_KEY: priv } = process.env;
  if (!cur || !next || !pub || !priv) return res.status(503).json({ error: 'not-configured' });

  const body = await rawBody(req);
  const host = req.headers['x-forwarded-host'] || req.headers.host;
  try {
    const ok = await new Receiver({ currentSigningKey: cur, nextSigningKey: next })
      .verify({ signature: String(req.headers['upstash-signature'] || ''), body, url: `https://${host}/api/push-send` });
    if (!ok) return res.status(401).json({ error: 'signature' });
  } catch (e) {
    return res.status(401).json({ error: 'signature' });
  }

  let msg;
  try { msg = JSON.parse(body); } catch (e) { return res.status(400).json({ error: 'bad-body' }); }

  webpush.setVapidDetails(process.env.VAPID_SUBJECT || `https://${host}`, pub, priv);
  try {
    const pushHost = (() => { try { return new URL(msg.sub.endpoint).hostname; } catch (x) { return '?'; } })();
    const r = await webpush.sendNotification(msg.sub, JSON.stringify({ iv: msg.iv, ct: msg.ct, key: msg.key, at: msg.at }), {
      TTL: 30 * 60, urgency: 'high', topic: undefined
    });
    console.log('push sent', pushHost, r && r.statusCode, String(msg.key || '').split(':')[0]);
    return res.status(200).json({ ok: true, status: r && r.statusCode });
  } catch (e) {
    // 404/410: the device unsubscribed or reinstalled; retrying will never work
    if (e && (e.statusCode === 404 || e.statusCode === 410)) { console.log('push gone', e.statusCode); return res.status(200).json({ gone: true }); }
    console.error('push', e && e.statusCode, e && e.body);
    return res.status(502).json({ error: 'push-failed' });
  }
}
