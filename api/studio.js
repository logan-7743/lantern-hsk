import { createHash, timingSafeEqual } from 'node:crypto'
import { sql, authorized, json, readBody } from './_lib.js'
import { limit, clientIp } from './_ratelimit.js'
import { OWNER } from './_session.js'
import { slim } from './_studio.js'

// The owner's private creator dashboard (/studio). To everyone else this address does not exist: 404, never a hint.
//   GET   the owner's session          → the last upload
//   POST  Authorization: Bearer STUDIO_KEY → replaces it (sent by scripts/studio-push.mjs). Off while STUDIO_KEY is not set.
const MAX = 1_000_000
let ready
const ensure = () => (ready ||= sql`create table if not exists studio (id text primary key, data jsonb not null, updated_at timestamptz not null default now())`)
const h = v => createHash('sha256').update(String(v)).digest()
const nothing = res => json(res, 404, { error: 'Not found' })

export default async function handler(req, res) {
  try {
    if (!(await limit(req, res, [[`studio:ip:${clientIp(req)}`, 120, 600]]))) return
    if (req.method === 'GET') {
      if ((await authorized(req)) !== OWNER) return nothing(res)
      await ensure()
      const [row] = await sql`select data from studio where id = ${OWNER}`
      // Marks this device as the owner's, so its visits to the links page are counted apart even after signing out.
      res.setHeader('set-cookie', 'lantern_mine=1; Path=/; Max-Age=31536000; HttpOnly; Secure; SameSite=Lax')
      return json(res, 200, { data: row?.data ?? null })
    }
    const want = process.env.STUDIO_KEY, got = (req.headers.authorization || '').replace(/^Bearer\s+/i, '')
    if (req.method !== 'POST' || !want || !got || !timingSafeEqual(h(want), h(got))) return nothing(res)
    if (+(req.headers['content-length'] || 0) > MAX) return json(res, 413, { error: 'Too large' })
    const data = slim(await readBody(req).catch(() => null))
    if (!data) return json(res, 400, { error: 'Not a dashboard file' })
    const text = JSON.stringify(data)
    if (text.length > MAX) return json(res, 413, { error: 'Too large' })
    await ensure()
    await sql`insert into studio (id, data) values (${OWNER}, ${text}::jsonb) on conflict (id) do update set data = excluded.data, updated_at = now()`
    return json(res, 200, { ok: true, bytes: text.length })
  } catch (e) {
    console.error(e)
    return json(res, 500, { error: 'Server error' })
  }
}
