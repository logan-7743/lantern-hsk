import { neon } from '@neondatabase/serverless'
import { timingSafeEqual, createHash } from 'node:crypto'
import { OWNER, readCookie, verifySession } from './_session.js'

export const sql = neon(process.env.DATABASE_URL)

// lantern_state holds one row of progress per account (id = users.id). The owner's row is 'me' and has no users row:
// that account signs in with LANTERN_USER / LANTERN_PASS_HASH from the environment.
let ready
export const ensureSchema = () => (ready ||= Promise.all([
  sql`create table if not exists lantern_state (
    id text primary key,
    data jsonb not null,
    version integer not null default 1,
    updated_at timestamptz not null default now()
  )`,
  sql`create table if not exists users (
    id text primary key,
    email text not null unique,
    pass text not null,
    created_at timestamptz not null default now(),
    last_seen date
  )`,
])).then(() => Promise.all([
  // pass is '' for an account that only signs in with Google. Sessions issued before valid_from are refused
  // (set when a password is reset or by "sign out everywhere", so a stolen or stale session stops working).
  sql`alter table users add column if not exists valid_from timestamptz`,
  sql`alter table users add column if not exists google boolean not null default false`,
  // The owner has no users row, so "sign out everywhere" notes its valid_from here.
  sql`create table if not exists owner_session (id text primary key, valid_from timestamptz not null)`,
  sql`create table if not exists resets (token_hash text primary key, user_id text not null, expires timestamptz not null)`,
  // Who comes back: one row per account per day it was opened (UTC), and the first time each milestone was reached.
  // Read by scripts/stats.mjs; deleted with the account. The owner is not counted.
  sql`create table if not exists active_days (user_id text not null, day date not null, studied boolean not null default false, primary key (user_id, day))`,
  sql`create table if not exists milestones (user_id text not null, name text not null, at timestamptz not null default now(), primary key (user_id, name))`,
]))

// Who is asking: the account id from the session cookie, or the owner for the bearer sync key (LANTERN_KEY, used by
// scripts and localhost). null when not signed in, or when the account has since been deleted.
const h = v => createHash('sha256').update(String(v)).digest()
export async function authorized(req) {
  const s = await verifySession(readCookie(req.headers.cookie), process.env.SESSION_SECRET)
  if (s) await ensureSchema()
  if (s?.id === OWNER) {
    const [old] = await sql`select 1 from owner_session where id = ${OWNER} and valid_from > to_timestamp(${s.iat})`
    return old ? null : OWNER
  }
  if (s) {
    // One query checks the account still exists, that this session is not older than its last password reset,
    // and notes that it was active today (for retention counts).
    const [u] = await sql`with u as (update users set last_seen = current_date
      where id = ${s.id} and (valid_from is null or valid_from <= to_timestamp(${s.iat})) returning id),
      d as (insert into active_days (user_id, day) select id, current_date from u on conflict do nothing)
      select id from u`
    return u ? s.id : null
  }
  const want = process.env.LANTERN_KEY
  const got = (req.headers.authorization || '').replace(/^Bearer\s+/i, '')
  return want && got && timingSafeEqual(h(want), h(got)) ? OWNER : null
}

// Counting must never break the request it is attached to, and never outlives a deleted account.
const count = async (id, query) => { if (id !== OWNER) try { await query() } catch (e) { console.error('not counted', e?.message) } }
export const milestone = (id, name) => count(id, () => sql`insert into milestones (user_id, name) select id, ${name} from users where id = ${id} on conflict do nothing`)
export const studiedToday = id => count(id, () => sql`insert into active_days (user_id, day, studied) select id, current_date, true from users where id = ${id}
  on conflict (user_id, day) do update set studied = true`)

// True when a browser sent this from another website. Such requests may not sign anyone in or change anything.
// (Scripts send no Origin; localhost dev goes through a proxy and is authorized by the sync key, not by a cookie.)
export function crossSite(req) {
  const origin = req.headers.origin
  if (!origin || /^Bearer\s/i.test(req.headers.authorization || '')) return false
  try { return new URL(origin).host !== req.headers.host } catch { return true }
}

// Every session of this account issued before now stops working, on every device.
export async function endSessions(id) {
  await ensureSchema()
  if (id === OWNER) await sql`insert into owner_session (id, valid_from) values (${OWNER}, now()) on conflict (id) do update set valid_from = now()`
  else await sql`update users set valid_from = now() where id = ${id}`
}

export function json(res, status, body) {
  res.statusCode = status
  res.setHeader('content-type', 'application/json')
  res.setHeader('cache-control', 'no-store')
  res.end(JSON.stringify(body))
}

export async function readBody(req) {
  if (req.body && typeof req.body === 'object') return req.body
  const chunks = []
  for await (const c of req) chunks.push(c)
  return JSON.parse(Buffer.concat(chunks).toString('utf8') || '{}')
}
