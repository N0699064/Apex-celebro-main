// Password hashing (scrypt) and signed session tokens (HMAC-SHA256), using only node:crypto.
import crypto from 'node:crypto';

export const ROLES = ['client', 'agent', 'super_admin'];
// Each sign-in page only accepts its own kind of account.
export const PORTAL_ROLE = { client: 'client', agent: 'agent', admin: 'super_admin' };

export const COOKIE_NAME = 'apex_support_session';
const SESSION_TTL = { client: 7 * 24 * 3600, agent: 12 * 3600, super_admin: 12 * 3600 };

const SCRYPT = { N: 16384, r: 8, p: 1, keylen: 64 };

export function hashPassword(password) {
  const salt = crypto.randomBytes(16);
  const hash = crypto.scryptSync(password, salt, SCRYPT.keylen, { N: SCRYPT.N, r: SCRYPT.r, p: SCRYPT.p });
  return `scrypt$${SCRYPT.N}$${SCRYPT.r}$${SCRYPT.p}$${salt.toString('base64')}$${hash.toString('base64')}`;
}

export function verifyPassword(password, stored) {
  if (typeof stored !== 'string' || !stored.startsWith('scrypt$')) return false;
  const [, N, r, p, saltB64, hashB64] = stored.split('$');
  const expected = Buffer.from(hashB64, 'base64');
  const actual = crypto.scryptSync(String(password), Buffer.from(saltB64, 'base64'), expected.length, { N: Number(N), r: Number(r), p: Number(p) });
  return crypto.timingSafeEqual(actual, expected);
}

// A hash of a random password, used to spend the same time when the email is unknown.
export const DUMMY_HASH = hashPassword(crypto.randomBytes(16).toString('hex'));

export function passwordProblem(password) {
  if (typeof password !== 'string' || password.length < 10) return 'Use at least 10 characters for your password.';
  if (password.length > 200) return 'That password is too long.';
  if (!/[A-Za-z]/.test(password) || !/[0-9]/.test(password)) return 'Use a mix of letters and numbers.';
  return null;
}

const sign = (payload, secret) => crypto.createHmac('sha256', secret).update(payload).digest('base64url');

export function createSessionToken(user, secret, now = Date.now()) {
  const exp = Math.floor(now / 1000) + (SESSION_TTL[user.role] || 3600);
  const payload = Buffer.from(JSON.stringify({ uid: user.id, role: user.role, sv: user.sessionVersion || 0, exp })).toString('base64url');
  return { token: `${payload}.${sign(payload, secret)}`, maxAge: exp - Math.floor(now / 1000) };
}

export function readSessionToken(token, secret, now = Date.now()) {
  if (!token || typeof token !== 'string' || !secret) return null;
  const [payload, sig] = token.split('.');
  if (!payload || !sig) return null;
  const expected = Buffer.from(sign(payload, secret));
  const given = Buffer.from(sig);
  if (expected.length !== given.length || !crypto.timingSafeEqual(expected, given)) return null;
  try {
    const data = JSON.parse(Buffer.from(payload, 'base64url').toString());
    if (!data.exp || data.exp * 1000 < now) return null;
    return data;
  } catch { return null; }
}

export function parseCookies(header = '') {
  const out = {};
  for (const part of header.split(';')) {
    const i = part.indexOf('=');
    if (i > 0) out[part.slice(0, i).trim()] = decodeURIComponent(part.slice(i + 1).trim());
  }
  return out;
}

export function sessionCookie(token, maxAge, secure) {
  return `${COOKIE_NAME}=${token}; Path=/api/support; HttpOnly; SameSite=Strict; Max-Age=${maxAge}${secure ? '; Secure' : ''}`;
}

export function clearCookie(secure) {
  return `${COOKIE_NAME}=; Path=/api/support; HttpOnly; SameSite=Strict; Max-Age=0${secure ? '; Secure' : ''}`;
}

export function safeEqual(a, b) {
  const x = crypto.createHash('sha256').update(String(a)).digest();
  const y = crypto.createHash('sha256').update(String(b)).digest();
  return crypto.timingSafeEqual(x, y);
}
