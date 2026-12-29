import { neon } from '@neondatabase/serverless'
import { timingSafeEqual, createHash } from 'node:crypto'
import { OWNER, readCookie, verifyToken } from './_session.js'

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
]))

// Who is asking: the account id from the session cookie, or the owner for the bearer sync key (LANTERN_KEY, used by
// scripts and localhost). null when not signed in, or when the account has since been deleted.
const h = v => createHash('sha256').update(String(v)).digest()
export async function authorized(req) {
  const id = await verifyToken(readCookie(req.headers.cookie), process.env.SESSION_SECRET)
  if (id === OWNER) return OWNER
  if (id) {
    await ensureSchema()
    // One query checks the account still exists and notes the day it was last active (for retention counts).
    const [u] = await sql`update users set last_seen = current_date where id = ${id} returning id`
    return u ? id : null
  }
  const want = process.env.LANTERN_KEY
  const got = (req.headers.authorization || '').replace(/^Bearer\s+/i, '')
  return want && got && timingSafeEqual(h(want), h(got)) ? OWNER : null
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
