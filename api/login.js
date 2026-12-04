/*
 * POST { user, pass } -> { token, exp } or 401.  GET (Bearer token) -> { ok }.
 * See api/_auth.js for where the credentials live.
 */
import { authConfigured, checkPassword, makeToken, verifyToken } from './_auth.js';

const wait = ms => new Promise(r => setTimeout(r, ms));

export default async function handler(req, res) {
  res.setHeader('Cache-Control', 'no-store');
  if (!authConfigured()) return res.status(503).json({ error: 'not-configured' });
  if (req.method === 'GET') return res.status(verifyToken(req) ? 200 : 401).json({ ok: verifyToken(req) });
  if (req.method !== 'POST') { res.setHeader('Allow', 'GET, POST'); return res.status(405).json({ error: 'method' }); }

  const body = typeof req.body === 'string' ? JSON.parse(req.body || '{}') : (req.body || {});
  if (checkPassword(body.user, body.pass)) return res.status(200).json(makeToken());
  await wait(700 + Math.random() * 500); // slows down guessing
  return res.status(401).json({ error: 'invalid' });
}
