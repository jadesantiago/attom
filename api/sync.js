/*
 * Attom cloud sync — stores ONE end-to-end encrypted blob per sync code.
 * The server never sees the code or the data: the client sends
 *   id   = SHA-256 of the code (64 hex chars)
 *   body = { v: 1, iv, data }  (AES-GCM ciphertext, base64)
 * Concurrency: every write must send the ETag it last read (x-if-match),
 * so two devices syncing at once can never overwrite each other blindly.
 */
import { get, put, BlobPreconditionFailedError } from '@vercel/blob';
import { authConfigured, verifyToken } from './_auth.js';

const MAX = 3_500_000; // bytes of JSON
// Reads can report a weak ETag (W/"abc") while conditional writes need the strong form ("abc").
const strong = e => String(e || '').replace(/^W\//, '');

export default async function handler(req, res) {
  res.setHeader('Cache-Control', 'no-store');
  if (authConfigured() && !verifyToken(req)) return res.status(401).json({ error: 'login' });
  const id = String((req.query && req.query.id) || '');
  if (!/^[a-f0-9]{64}$/.test(id)) return res.status(400).json({ error: 'bad-id' });
  const pathname = `sync/${id}.json`;

  try {
    if (req.method === 'GET') {
      const r = await get(pathname, { access: 'private', useCache: false });
      if (!r || r.statusCode !== 200) return res.status(404).json({ error: 'not-found' });
      const text = await new Response(r.stream).text();
      res.setHeader('x-sync-etag', strong(r.blob.etag));
      res.setHeader('Content-Type', 'application/json');
      return res.status(200).send(text);
    }

    if (req.method === 'PUT') {
      const body = typeof req.body === 'string' ? JSON.parse(req.body) : req.body;
      if (!body || body.v !== 1 || typeof body.iv !== 'string' || typeof body.data !== 'string') {
        return res.status(400).json({ error: 'bad-body' });
      }
      const text = JSON.stringify({ v: 1, iv: body.iv, data: body.data, z: !!body.z });
      if (text.length > MAX) return res.status(413).json({ error: 'too-large' });

      const ifMatch = strong(req.headers['x-if-match']);
      const opts = { access: 'private', contentType: 'application/json', addRandomSuffix: false, cacheControlMaxAge: 60 };
      if (ifMatch && ifMatch !== 'none') opts.ifMatch = ifMatch;   // update: only if unchanged since read
      else opts.allowOverwrite = false;                             // create: fail if someone created it first

      const blob = await put(pathname, text, opts);
      return res.status(200).json({ ok: true, etag: strong(blob.etag) });
    }

    res.setHeader('Allow', 'GET, PUT');
    return res.status(405).json({ error: 'method' });
  } catch (e) {
    if (e instanceof BlobPreconditionFailedError || /already exists|precondition/i.test(String(e && e.message))) {
      return res.status(409).json({ error: 'conflict' });
    }
    console.error(e);
    return res.status(500).json({ error: 'server' });
  }
}
