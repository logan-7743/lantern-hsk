import { sql, ensureSchema, authorized, crossSite, json, milestone, readBody, studiedToday } from './_lib.js'
import { mergeState } from '../src/lib/merge.js'
import { limit, clientIp } from './_ratelimit.js'
import { OWNER, cookie, readCookie } from './_session.js'

const MAX = 3_000_000 // characters of progress per account (a heavy user is around 100,000)

// GET  -> { data, version, updatedAt, user }
// POST { data, base, user } -> merges this device's state into the account's cloud copy and returns the result.
// `user` is the account this device's local copy belongs to (devices from before accounts send none: the owner).
// If someone else is signed in now, nothing is merged: 409 { error: 'other-user', user } tells the device to start clean.
export default async function handler(req, res) {
  // Count unauthenticated attempts too (key guessing), then normal sync traffic.
  if (!(await limit(req, res, [[`state:ip:${clientIp(req)}`, 240, 600]]))) return
  if (crossSite(req)) return json(res, 403, { error: 'Wrong site' })
  const ID = await authorized(req)
  if (!ID && readCookie(req.headers.cookie)) res.setHeader('set-cookie', cookie('', 0)) // an ended session: drop it, so the pages close too
  if (!ID) return json(res, 401, { error: 'Wrong or missing sync key' })
  try {
    await ensureSchema()
    if (req.method === 'GET') {
      const [row] = await sql`select data, version, updated_at from lantern_state where id = ${ID}`
      return json(res, 200, row ? { data: row.data, version: row.version, updatedAt: row.updated_at, user: ID } : { data: null, version: 0, user: ID })
    }
    if (req.method !== 'POST') return json(res, 405, { error: 'GET or POST' })

    if (+(req.headers['content-length'] || 0) > MAX) return json(res, 413, { error: 'Too large' })
    const { data, base, user } = await readBody(req)
    if (!data || typeof data !== 'object' || Array.isArray(data)) return json(res, 400, { error: 'data required' })
    if ((user || OWNER) !== ID) return json(res, 409, { error: 'other-user', user: ID })
    // Optimistic concurrency: if another device wrote in between, merge again on top of its write.
    for (let attempt = 0; attempt < 4; attempt++) {
      const [row] = await sql`select data, version from lantern_state where id = ${ID}`
      const merged = mergeState(row?.data ?? null, data, row ? base : null)
      const text = JSON.stringify(merged)
      if (text.length > MAX) return json(res, 413, { error: 'Too large' }) // merging adds up, so check the result too
      const out = row
        ? await sql`update lantern_state set data = ${text}::jsonb, version = version + 1, updated_at = now()
                    where id = ${ID} and version = ${row.version} returning version, updated_at`
        : await sql`insert into lantern_state (id, data) values (${ID}, ${text}::jsonb)
                    on conflict (id) do nothing returning version, updated_at`
      if (out.length && (merged.xp || 0) > (row?.data.xp || 0)) {
        await studiedToday(ID)
        if (Object.keys(merged.completed || {}).length && !Object.keys(row?.data.completed || {}).length) await milestone(ID, 'lesson')
      }
      if (out.length) return json(res, 200, { data: merged, version: out[0].version, updatedAt: out[0].updated_at, user: ID })
    }
    return json(res, 409, { error: 'Busy, try again' })
  } catch (e) {
    console.error(e)
    return json(res, 500, { error: 'Server error' })
  }
}
