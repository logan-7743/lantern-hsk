import { scryptSync, timingSafeEqual } from 'node:crypto'
import { json, readBody } from './_lib.js'
import { COOKIE, MAX_AGE, makeToken } from './_session.js'
import { limit, clientIp } from './_ratelimit.js'

const cookie = (value, maxAge) => `${COOKIE}=${value}; Path=/; Max-Age=${maxAge}; HttpOnly; Secure; SameSite=Lax`

// POST { username, password } -> sets the session cookie.  DELETE -> signs out.
export default async function handler(req, res) {
  if (req.method === 'DELETE') { res.setHeader('set-cookie', cookie('', 0)); return json(res, 200, { ok: true }) }
  if (req.method !== 'POST') return json(res, 405, { error: 'POST' })
  // Brute-force guard: 10 tries per IP per 15 minutes, 60 per hour from everyone combined.
  if (!(await limit(req, res, [[`login:ip:${clientIp(req)}`, 10, 900], ['login:all', 60, 3600]]))) return
  const { username = '', password = '' } = await readBody(req).catch(() => ({}))
  const [salt, hash] = (process.env.LANTERN_PASS_HASH || '').split(':')
  const okUser = username.trim().toLowerCase() === (process.env.LANTERN_USER || '').toLowerCase()
  const okPass = salt && hash && timingSafeEqual(scryptSync(String(password), salt, 32), Buffer.from(hash, 'hex'))
  if (!(okUser && okPass)) {
    await new Promise(r => setTimeout(r, 800)) // slow down guessing
    return json(res, 401, { error: 'Wrong username or password' })
  }
  res.setHeader('set-cookie', cookie(encodeURIComponent(await makeToken(process.env.LANTERN_USER, process.env.SESSION_SECRET)), MAX_AGE))
  return json(res, 200, { ok: true, user: process.env.LANTERN_USER })
}
