// Signed session cookie, verifiable in both the edge middleware and Node functions (Web Crypto).
export const COOKIE = 'lantern_session'
export const cookie = (value, maxAge) => `${COOKIE}=${value}; Path=/; Max-Age=${maxAge}; HttpOnly; Secure; SameSite=Lax`
export const MAX_AGE = 60 * 60 * 24 * 365 // stay signed in on the phone for a year

const enc = new TextEncoder()
const b64 = buf => btoa(String.fromCharCode(...new Uint8Array(buf))).replace(/\+/g, '-').replace(/\//g, '_').replace(/=+$/, '')
async function hmac(secret, msg) {
  const key = await crypto.subtle.importKey('raw', enc.encode(secret), { name: 'HMAC', hash: 'SHA-256' }, false, ['sign'])
  return b64(await crypto.subtle.sign('HMAC', key, enc.encode(msg)))
}
const same = (a, b) => { if (a.length !== b.length) return false; let x = 0; for (let i = 0; i < a.length; i++) x |= a.charCodeAt(i) ^ b.charCodeAt(i); return x === 0 }

// The owner's account id. Its progress is the original single-user row, and the bearer sync key acts as this account.
export const OWNER = 'me'

// Token: u1.<account id>.<expiry>.<signature>. Account ids are made by the server and contain no dots.
export async function makeToken(id, secret, now = Date.now()) {
  const body = `u1.${id}.${Math.floor(now / 1000) + MAX_AGE}`
  return `${body}.${await hmac(secret, body)}`
}
// Returns the account id the token was issued to, or null.
export const verifyToken = async (token, secret) => (await verifySession(token, secret))?.id ?? null
// { id, iat } (iat = when it was issued, in seconds), or null. Accounts can refuse tokens issued before a password change.
export async function verifySession(token, secret) {
  if (!token || !secret) return null
  const i = token.lastIndexOf('.')
  if (i < 0) return null
  const body = token.slice(0, i), sig = token.slice(i + 1)
  if (!same(sig, await hmac(secret, body))) return null
  const parts = body.split('.')
  // Cookies issued before accounts existed are "<username>.<expiry>": those all belong to the owner.
  const [id, exp] = parts.length === 3 && parts[0] === 'u1' ? [parts[1], parts[2]] : [OWNER, parts[parts.length - 1]]
  return +exp * 1000 > Date.now() ? { id, iat: +exp - MAX_AGE } : null
}
export function readCookie(header, name = COOKIE) {
  const m = (header || '').match(new RegExp(`(?:^|;\\s*)${name}=([^;]+)`))
  return m ? decodeURIComponent(m[1]) : null
}
