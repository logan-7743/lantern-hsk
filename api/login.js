import { createHash, createPublicKey, randomBytes, scryptSync, timingSafeEqual, verify as verifySig } from 'node:crypto'
import { sql, ensureSchema, authorized, crossSite, endSessions, json, readBody } from './_lib.js'
import { cookie, MAX_AGE, OWNER, makeToken, readCookie } from './_session.js'
import { limit, clientIp } from './_ratelimit.js'
import { spent, forgetUsage } from './_budget.js'

// Accounts. Everything about signing in lives in this one function:
//   GET                                   -> { user, email, owner, signup, ai: { used, cap } }   who is signed in, whether
//                                            sign-up is open, and this month's AI spending in dollars
//   POST { username, password }           -> signs in (the owner by LANTERN_USER, everyone else by email)
//   POST { action: 'signup', email, password, code? } -> creates an account and signs in
//   POST { action: 'google', access_token | credential, code? } -> signs in with Google (creates the account if allowed);
//                                            the Google account named by OWNER_EMAIL is the owner
//   POST { action: 'forgot', email }      -> emails a link to choose a new password (always answers ok)
//   POST { action: 'reset', token, password }         -> sets the new password and signs in
//   POST { action: 'delete', password | confirm }     -> deletes the signed-in account and its progress
//                                            (an account with no password types its email as `confirm`)
//   POST { action: 'signout-all' }        -> ends every session of the signed-in account, this one included
//   DELETE                                -> signs out
//
// SIGNUP (env) decides who may create an account: unset or 'closed' = nobody, 'open' = anyone,
// anything else = an invite code the person must type.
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

// ---- Sign in with Google. The page gets an ID token from Google's button; it is a JWT signed by Google, checked
// here against Google's public keys. Only the client id is needed (GOOGLE_CLIENT_ID, not a secret).
let gKeys, gKeysAt = 0
// Our own button sends the page to Google, which returns an access token. Google's tokeninfo endpoint says who it belongs
// to and which app it was issued for; it only counts if that app is this one.
async function googleAccess(accessToken) {
  if (!accessToken || !process.env.GOOGLE_CLIENT_ID) return null
  const r = await fetch('https://oauth2.googleapis.com/tokeninfo?access_token=' + encodeURIComponent(String(accessToken)))
  if (!r.ok) return null
  const t = await r.json()
  const good = t.aud === process.env.GOOGLE_CLIENT_ID && +t.expires_in > 0 && String(t.email_verified) === 'true' && typeof t.email === 'string'
  return good ? t : null
}
async function googleClaims(credential) {
  const [h, p, s] = String(credential || '').split('.')
  if (!h || !p || !s || !process.env.GOOGLE_CLIENT_ID) return null
  const parse = x => JSON.parse(Buffer.from(x, 'base64url').toString('utf8'))
  let head, claims
  try { head = parse(h); claims = parse(p) } catch { return null }
  if (head.alg !== 'RS256') return null
  if (!gKeys || Date.now() - gKeysAt > 3600e3 || !gKeys.some(k => k.kid === head.kid)) {
    gKeys = (await (await fetch('https://www.googleapis.com/oauth2/v3/certs')).json()).keys || []
    gKeysAt = Date.now()
  }
  const jwk = gKeys.find(k => k.kid === head.kid)
  if (!jwk || !verifySig('RSA-SHA256', Buffer.from(`${h}.${p}`), createPublicKey({ key: jwk, format: 'jwk' }), Buffer.from(s, 'base64url'))) return null
  const good = ['accounts.google.com', 'https://accounts.google.com'].includes(claims.iss) && claims.aud === process.env.GOOGLE_CLIENT_ID
    && claims.exp * 1000 > Date.now() && claims.email_verified === true && typeof claims.email === 'string'
  return good ? claims : null
}

// ---- Password reset by email (Resend). RESEND_API_KEY turns it on; MAIL_FROM is the sender once a domain is verified.
const sha = v => createHash('sha256').update(String(v)).digest('hex')
export const canMail = () => Boolean(process.env.RESEND_API_KEY)
async function sendReset(to, link) {
  const r = await fetch('https://api.resend.com/emails', {
    method: 'POST',
    headers: { authorization: `Bearer ${process.env.RESEND_API_KEY}`, 'content-type': 'application/json' },
    body: JSON.stringify({
      from: process.env.MAIL_FROM || 'Lantern <onboarding@resend.dev>',
      to: [to],
      subject: 'Choose a new Lantern password',
      text: `Someone asked to reset the password for your Lantern account.\n\nChoose a new one here (the link works for one hour):\n${link}\n\nIf that wasn't you, ignore this email and nothing changes.`,
    }),
  })
  if (!r.ok) console.error('reset email not sent', r.status, (await r.text()).slice(0, 200))
  return r.ok
}

async function signIn(res, id, extra = {}) {
  res.setHeader('set-cookie', cookie(encodeURIComponent(await makeToken(id, process.env.SESSION_SECRET)), MAX_AGE))
  return json(res, 200, { ok: true, user: id, ...extra })
}

export default async function handler(req, res) {
  try {
    // Another website must not be able to sign a visitor in to an account of its choosing, or out.
    if (req.method !== 'GET' && crossSite(req)) return json(res, 403, { error: 'Wrong site' })
    if (req.method === 'DELETE') { res.setHeader('set-cookie', cookie('', 0)); return json(res, 200, { ok: true }) }
    if (req.method === 'GET') {
      const id = await authorized(req)
      const how = { signup: signupMode(), google: process.env.GOOGLE_CLIENT_ID || null, reset: canMail() }
      if (!id && readCookie(req.headers.cookie)) res.setHeader('set-cookie', cookie('', 0)) // an ended session: drop it, so the pages close too
      if (!id) return json(res, 200, { user: null, ...how })
      const ai = await spent(id).then(s => ({ used: s.used, cap: s.cap, firstDay: s.firstDay }), () => null)
      if (id === OWNER) return json(res, 200, { user: id, email: process.env.OWNER_EMAIL || process.env.LANTERN_USER || 'owner', owner: true, ...how, ai })
      const [u] = await sql`select email, pass <> '' as has_pass from users where id = ${id}`
      return json(res, 200, { user: id, email: u?.email, owner: false, hasPassword: !!u?.has_pass, ...how, ai })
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

    if (body.action === 'google') {
      if (!(await limit(req, res, [[`login:ip:${ip}`, 10, 900]]))) return // nothing to guess here, so no shared limit that password guessing could use up
      const g = body.access_token ? await googleAccess(body.access_token) : await googleClaims(body.credential)
      if (!g) return json(res, 401, { error: 'Google sign-in did not work. Try again.' })
      const email = g.email.trim().toLowerCase()
      // The owner signs in with Google too: OWNER_EMAIL names the Google account that opens the owner's progress.
      if (process.env.OWNER_EMAIL && email === process.env.OWNER_EMAIL.trim().toLowerCase()) return signIn(res, OWNER)
      await ensureSchema()
      const [u] = await sql`select id, google from users where email = ${email}`
      if (u) {
        // Google has proved this person owns the address. If the account was made with a password before that proof,
        // whoever made it may not be them: drop that password and its sessions (they can set a new one by email).
        if (!u.google) await sql`update users set google = true, pass = '', valid_from = now() where id = ${u.id}`
        if (!u.google) await new Promise(done => setTimeout(done, 1100)) // the new session must be issued after valid_from
        return signIn(res, u.id)
      }
      const mode = signupMode()
      if (mode === 'closed') return json(res, 403, { error: 'Sign-ups are not open yet.' })
      if (mode === 'code' && !same(String(body.code ?? '').trim(), process.env.SIGNUP.trim())) return json(res, 403, { error: 'Enter your invite code first, then use Google.', needCode: true })
      if (!(await limit(req, res, [[`signup:ip:${ip}`, 5, 3600], ['signup:all', 300, 86400]]))) return
      const id = 'u' + randomBytes(9).toString('hex')
      const made = await sql`insert into users (id, email, pass, google) values (${id}, ${email}, '', true) on conflict (email) do nothing returning id`
      if (!made.length) return json(res, 409, { error: 'Try again.' })
      return signIn(res, id, { created: true })
    }

    if (body.action === 'forgot') {
      // 5 requests per IP per hour, 3 per address per day; the answer never says whether the address has an account.
      const email = String(body.email ?? '').trim().toLowerCase()
      if (!(await limit(req, res, [[`forgot:ip:${ip}`, 5, 3600], [`forgot:to:${sha(email).slice(0, 24)}`, 3, 86400], ['forgot:all', 200, 86400]]))) return
      if (!canMail()) return json(res, 503, { error: 'Password reset by email is not set up yet.' })
      await ensureSchema()
      const [u] = EMAIL.test(email) ? await sql`select id from users where email = ${email}` : []
      if (u) {
        const token = randomBytes(32).toString('base64url')
        await sql`delete from resets where user_id = ${u.id} or expires < now()`
        await sql`insert into resets (token_hash, user_id, expires) values (${sha(token)}, ${u.id}, now() + interval '1 hour')`
        // The site's own address, never one taken from the request, so the link cannot be pointed somewhere else.
        const host = process.env.VERCEL_PROJECT_PRODUCTION_URL || req.headers.host
        await sendReset(email, `https://${host}/login.html#reset=${token}`)
      }
      return json(res, 200, { ok: true })
    }

    if (body.action === 'reset') {
      if (!(await limit(req, res, [[`login:ip:${ip}`, 10, 900]]))) return
      if (password.length < 8 || password.length > 200) return json(res, 400, { error: 'Use a password of at least 8 characters.' })
      await ensureSchema()
      const [r] = await sql`delete from resets where token_hash = ${sha(body.token ?? '')} and expires > now() returning user_id`
      if (!r) { await slow(); return json(res, 400, { error: 'That link has expired or was already used. Ask for a new one.' }) }
      // New password, and every session from before this moment stops working.
      await sql`update users set pass = ${hashPass(password)}, valid_from = now() where id = ${r.user_id}`
      await new Promise(done => setTimeout(done, 1100)) // the new session must be issued after valid_from (whole seconds)
      return signIn(res, r.user_id)
    }

    if (body.action === 'signout-all') {
      const id = await authorized(req)
      if (!id) return json(res, 401, { error: 'Sign in required' })
      await endSessions(id)
      await new Promise(done => setTimeout(done, 1100)) // signing straight back in must count as later (whole seconds)
      res.setHeader('set-cookie', cookie('', 0))
      return json(res, 200, { ok: true })
    }

    if (body.action === 'delete') {
      const id = await authorized(req)
      if (!id) return json(res, 401, { error: 'Sign in required' })
      if (id === OWNER) return json(res, 400, { error: 'The owner account cannot be deleted here.' })
      if (!(await limit(req, res, [[`login:ip:${ip}`, 10, 900]]))) return
      const [u] = await sql`select pass, email from users where id = ${id}`
      // A Google-only account has no password to ask for: typing the account's email confirms instead.
      const sure = u && (u.pass ? checkPass(password, u.pass) : String(body.confirm ?? '').trim().toLowerCase() === u.email)
      if (!sure) { await slow(); return json(res, 401, { error: u?.pass ? 'Wrong password' : 'Type your account email to confirm' }) }
      await sql`delete from resets where user_id = ${id}`
      await sql`delete from lantern_state where id = ${id}`
      await sql`delete from active_days where user_id = ${id}`
      await sql`delete from milestones where user_id = ${id}`
      await forgetUsage(id)
      await sql`delete from users where id = ${id}`
      res.setHeader('set-cookie', cookie('', 0))
      return json(res, 200, { ok: true, deleted: true })
    }

    // Brute-force guard: 10 tries per IP per 15 minutes, 30 per account per hour, 300 per hour from everyone combined.
    const name = String(body.username ?? body.email ?? '').trim().toLowerCase()
    if (!(await limit(req, res, [[`login:ip:${ip}`, 10, 900], [`login:to:${sha(name).slice(0, 24)}`, 30, 3600], ['login:all', 300, 3600]]))) return
    const owner = (process.env.LANTERN_USER || '').toLowerCase()
    if (owner && name === owner) {
      // Optional: with no LANTERN_PASS_HASH set, the owner signs in with Google only (OWNER_EMAIL).
      if (checkPass(password, process.env.LANTERN_PASS_HASH)) return signIn(res, OWNER)
    } else {
      await ensureSchema()
      const [u] = name ? await sql`select id, pass from users where email = ${name}` : []
      // An unknown email costs the same hashing time as a wrong password, so the answer does not reveal which it was.
      // (An account that only uses Google has no password: it is hashed against the dummy too, and never matches.)
      if (checkPass(password, u?.pass || DUMMY) && u?.pass) return signIn(res, u.id)
    }
    await slow()
    return json(res, 401, { error: 'Wrong email or password' })
  } catch (e) {
    console.error(e)
    return json(res, 500, { error: 'Server error' })
  }
}
