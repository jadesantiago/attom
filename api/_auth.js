/*
 * Login for Attom (files starting with _ are not routes on Vercel).
 * The password is never in the code (this repo is public): Vercel holds
 *   AUTH_USER       the user name, compared case- and accent-insensitively
 *   AUTH_PASS_HASH  "salt:hash" in hex, scrypt(password, salt, 64)
 *   AUTH_SECRET     random key that signs session tokens
 * A token is base64url({ u, exp }) + "." + HMAC-SHA256 of that part.
 */
import { scryptSync, timingSafeEqual, createHmac } from 'node:crypto';

export const SESSION_DAYS = 30;

export const normUser = s => String(s || '').normalize('NFD').replace(/[̀-ͯ]/g, '').trim().replace(/\s+/g, ' ').toLowerCase();

export const authConfigured = () => !!(process.env.AUTH_USER && process.env.AUTH_PASS_HASH && process.env.AUTH_SECRET);

export function checkPassword(user, pass) {
  if (!authConfigured()) return false;
  const [salt, hash] = String(process.env.AUTH_PASS_HASH).split(':');
  if (!salt || !hash) return false;
  const got = scryptSync(String(pass || ''), Buffer.from(salt, 'hex'), 64);
  const want = Buffer.from(hash, 'hex');
  const passOk = got.length === want.length && timingSafeEqual(got, want);   // always run scrypt, even for a wrong user
  return passOk && normUser(user) === normUser(process.env.AUTH_USER);
}

const sign = part => createHmac('sha256', process.env.AUTH_SECRET).update(part).digest('base64url');

export function makeToken() {
  const exp = Date.now() + SESSION_DAYS * 86400000;
  const part = Buffer.from(JSON.stringify({ u: normUser(process.env.AUTH_USER), exp })).toString('base64url');
  return { token: `${part}.${sign(part)}`, exp };
}

export function verifyToken(req) {
  if (!authConfigured()) return false;
  const h = String(req.headers.authorization || '');
  const t = h.startsWith('Bearer ') ? h.slice(7) : '';
  const [part, mac] = t.split('.');
  if (!part || !mac) return false;
  const a = Buffer.from(sign(part)), b = Buffer.from(mac);
  if (a.length !== b.length || !timingSafeEqual(a, b)) return false;
  try { return JSON.parse(Buffer.from(part, 'base64url').toString()).exp > Date.now(); } catch (e) { return false; }
}
