import { sql, ensureSchema, authorized, json, readBody } from './_lib.js'
import { mergeState } from '../src/lib/merge.js'
import { limit, clientIp } from './_ratelimit.js'

const ID = 'me'

// GET  -> { data, version, updatedAt }
// POST { data, base } -> merges this device's state into the cloud copy and returns the result.
export default async function handler(req, res) {
  // Count unauthenticated attempts too (key guessing), then normal sync traffic.
  if (!(await limit(req, res, [[`state:ip:${clientIp(req)}`, 240, 600]]))) return
  if (!(await authorized(req))) return json(res, 401, { error: 'Wrong or missing sync key' })
  try {
    await ensureSchema()
    if (req.method === 'GET') {
      const [row] = await sql`select data, version, updated_at from lantern_state where id = ${ID}`
      return json(res, 200, row ? { data: row.data, version: row.version, updatedAt: row.updated_at } : { data: null, version: 0 })
    }
    if (req.method !== 'POST') return json(res, 405, { error: 'GET or POST' })

    if (+(req.headers['content-length'] || 0) > 3_000_000) return json(res, 413, { error: 'Too large' })
    const { data, base } = await readBody(req)
    if (!data || typeof data !== 'object') return json(res, 400, { error: 'data required' })
    // Optimistic concurrency: if another device wrote in between, merge again on top of its write.
    for (let attempt = 0; attempt < 4; attempt++) {
      const [row] = await sql`select data, version from lantern_state where id = ${ID}`
      const merged = mergeState(row?.data ?? null, data, row ? base : null)
      const out = row
        ? await sql`update lantern_state set data = ${JSON.stringify(merged)}::jsonb, version = version + 1, updated_at = now()
                    where id = ${ID} and version = ${row.version} returning version, updated_at`
        : await sql`insert into lantern_state (id, data) values (${ID}, ${JSON.stringify(merged)}::jsonb)
                    on conflict (id) do nothing returning version, updated_at`
      if (out.length) return json(res, 200, { data: merged, version: out[0].version, updatedAt: out[0].updated_at })
    }
    return json(res, 409, { error: 'Busy, try again' })
  } catch (e) {
    console.error(e)
    return json(res, 500, { error: 'Server error' })
  }
}
