import { randomBytes, scryptSync, timingSafeEqual } from 'node:crypto'
import { sql, ensureSchema, authorized, json, readBody } from './_lib.js'
import { COOKIE, MAX_AGE, OWNER, makeToken } from './_session.js'
import { limit, clientIp } from './_ratelimit.js'

// Accounts. Everything about signing in lives in this one function:
//   GET                                   -> { user, email, owner, signup }   who is signed in, and whether sign-up is open
//   POST { username, password }           -> signs in (the owner by LANTERN_USER, everyone else by email)
//   POST { action: 'signup', email, password, code? } -> creates an account and signs in
//   POST { action: 'delete', password }   -> deletes the signed-in account and its progress
//   DELETE                                -> signs out
//
// SIGNUP (env) decides who may create an account: unset or 'closed' = nobody, 'open' = anyone,
// anything else = an invite code the person must type.
const cookie = (value, maxAge) => `${COOKIE}=${value}; Path=/; Max-Age=${maxAge}; HttpOnly; Secure; SameSite=Lax`
const signupMode = () => { const m = (process.env.SIGNUP || 'closed').trim(); return m === 'open' || m === 'closed' ? m : 'code' }
const EMAIL = /^[^\s@]{1,64}@[^\s@]{1,200}\.[^\s@]{2,}$/

// Passwords are stored as salt:hash (scrypt), the same format as LANTERN_PASS_HASH.
const hashPass = (pw, salt = randomBytes(16).toString('hex')) => `${salt}:${scryptSync(String(pw), salt, 32).toString('hex')}`
function checkPass(pw, stored) {
  const [salt, hash] = String(stored || '').split(':')
  if (!salt || !hash) return false
  const want = Buffer.from(hash, 'hex'), got = scryptSync(String(pw), salt, 32)
  return want.length === got.length && timingSafeEqual(got, want)
}
const DUMMY = hashPass('not a real password')
const slow = () => new Promise(r => setTimeout(r, 800)) // slow down guessing
const same = (a, b) => { const x = Buffer.from(String(a)), y = Buffer.from(String(b)); return x.length === y.length && timingSafeEqual(x, y) }

async function signIn(res, id, extra = {}) {
  res.setHeader('set-cookie', cookie(encodeURIComponent(await makeToken(id, process.env.SESSION_SECRET)), MAX_AGE))
  return json(res, 200, { ok: true, user: id, ...extra })
}

export default async function handler(req, res) {
  try {
    if (req.method === 'DELETE') { res.setHeader('set-cookie', cookie('', 0)); return json(res, 200, { ok: true }) }
    if (req.method === 'GET') {
      const id = await authorized(req)
      if (!id) return json(res, 200, { user: null, signup: signupMode() })
      if (id === OWNER) return json(res, 200, { user: id, email: process.env.LANTERN_USER || 'owner', owner: true, signup: signupMode() })
      const [u] = await sql`select email from users where id = ${id}`
      return json(res, 200, { user: id, email: u?.email, owner: false, signup: signupMode() })
    }
    if (req.method !== 'POST') return json(res, 405, { error: 'POST' })
    const ip = clientIp(req)
    const body = await readBody(req).catch(() => ({}))
    const password = String(body.password ?? '')

    if (body.action === 'signup') {
      // New accounts: 5 per IP per hour, 300 a day from everyone combined.
      if (!(await limit(req, res, [[`signup:ip:${ip}`, 5, 3600], ['signup:all', 300, 86400]]))) return
      const mode = signupMode()
      if (mode === 'closed') return json(res, 403, { error: 'Sign-ups are not open yet.' })
      if (mode === 'code' && !same(String(body.code ?? '').trim(), process.env.SIGNUP.trim())) { await slow(); return json(res, 403, { error: 'That invite code is not right.' }) }
      const email = String(body.email ?? '').trim().toLowerCase()
      if (!EMAIL.test(email) || email.length > 254) return json(res, 400, { error: 'Enter a valid email address.' })
      if (password.length < 8 || password.length > 200) return json(res, 400, { error: 'Use a password of at least 8 characters.' })
      await ensureSchema()
      const id = 'u' + randomBytes(9).toString('hex')
      const made = await sql`insert into users (id, email, pass) values (${id}, ${email}, ${hashPass(password)}) on conflict (email) do nothing returning id`
      if (!made.length) return json(res, 409, { error: 'There is already an account with that email. Sign in instead.' })
      return signIn(res, id, { created: true })
    }

    if (body.action === 'delete') {
      const id = await authorized(req)
      if (!id) return json(res, 401, { error: 'Sign in required' })
      if (id === OWNER) return json(res, 400, { error: 'The owner account cannot be deleted here.' })
      if (!(await limit(req, res, [[`login:ip:${ip}`, 10, 900]]))) return
      const [u] = await sql`select pass from users where id = ${id}`
      if (!u || !checkPass(password, u.pass)) { await slow(); return json(res, 401, { error: 'Wrong password' }) }
      await sql`delete from lantern_state where id = ${id}`
      await sql`delete from users where id = ${id}`
      res.setHeader('set-cookie', cookie('', 0))
      return json(res, 200, { ok: true, deleted: true })
    }

    // Brute-force guard: 10 tries per IP per 15 minutes, 300 per hour from everyone combined.
    if (!(await limit(req, res, [[`login:ip:${ip}`, 10, 900], ['login:all', 300, 3600]]))) return
    const name = String(body.username ?? body.email ?? '').trim().toLowerCase()
    const owner = (process.env.LANTERN_USER || '').toLowerCase()
    if (owner && name === owner) {
      if (checkPass(password, process.env.LANTERN_PASS_HASH)) return signIn(res, OWNER)
    } else {
      await ensureSchema()
      const [u] = name ? await sql`select id, pass from users where email = ${name}` : []
      // An unknown email costs the same hashing time as a wrong password, so the answer does not reveal which it was.
      if (checkPass(password, u?.pass || DUMMY) && u) return signIn(res, u.id)
    }
    await slow()
    return json(res, 401, { error: 'Wrong email or password' })
  } catch (e) {
    console.error(e)
    return json(res, 500, { error: 'Server error' })
  }
}
