// Signed session cookie, verifiable in both the edge middleware and Node functions (Web Crypto).
export const COOKIE = 'lantern_session'
export const MAX_AGE = 60 * 60 * 24 * 365 // stay signed in on the phone for a year

const enc = new TextEncoder()
const b64 = buf => btoa(String.fromCharCode(...new Uint8Array(buf))).replace(/\+/g, '-').replace(/\//g, '_').replace(/=+$/, '')
async function hmac(secret, msg) {
  const key = await crypto.subtle.importKey('raw', enc.encode(secret), { name: 'HMAC', hash: 'SHA-256' }, false, ['sign'])
  return b64(await crypto.subtle.sign('HMAC', key, enc.encode(msg)))
}
const same = (a, b) => { if (a.length !== b.length) return false; let x = 0; for (let i = 0; i < a.length; i++) x |= a.charCodeAt(i) ^ b.charCodeAt(i); return x === 0 }

export async function makeToken(user, secret, now = Date.now()) {
  const body = `${user}.${Math.floor(now / 1000) + MAX_AGE}`
  return `${body}.${await hmac(secret, body)}`
}
export async function verifyToken(token, secret) {
  if (!token || !secret) return null
  const i = token.lastIndexOf('.')
  if (i < 0) return null
  const body = token.slice(0, i), sig = token.slice(i + 1)
  if (!same(sig, await hmac(secret, body))) return null
  const [user, exp] = body.split('.')
  return +exp * 1000 > Date.now() ? user : null
}
export function readCookie(header, name = COOKIE) {
  const m = (header || '').match(new RegExp(`(?:^|;\\s*)${name}=([^;]+)`))
  return m ? decodeURIComponent(m[1]) : null
}
