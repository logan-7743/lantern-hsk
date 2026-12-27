import { neon } from '@neondatabase/serverless'
import { timingSafeEqual, createHash } from 'node:crypto'
import { readCookie, verifyToken } from './_session.js'

export const sql = neon(process.env.DATABASE_URL)

let ready
export const ensureSchema = () => (ready ||= sql`
  create table if not exists lantern_state (
    id text primary key,
    data jsonb not null,
    version integer not null default 1,
    updated_at timestamptz not null default now()
  )`)

// Single-user app: a signed-in session cookie, or the bearer sync key (LANTERN_KEY) used by scripts and localhost.
const h = v => createHash('sha256').update(String(v)).digest()
export async function authorized(req) {
  if (await verifyToken(readCookie(req.headers.cookie), process.env.SESSION_SECRET)) return true
  const want = process.env.LANTERN_KEY
  const got = (req.headers.authorization || '').replace(/^Bearer\s+/i, '')
  return Boolean(want && got) && timingSafeEqual(h(want), h(got))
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
