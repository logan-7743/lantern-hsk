import { createHash, timingSafeEqual } from 'node:crypto'
import { sql, crossSite, json, readBody } from './_lib.js'
import { limit, clientIp } from './_ratelimit.js'

// Tap counts for the links page (public/logan/): one row per link per day (UTC), nothing about who tapped.
//   POST { to }                    adds one; open to visitors, limited per network address, known names only
//   GET  Authorization: Bearer …   reads the last 90 days; needs LINKS_KEY, and is off while that is not set
export const NAMES = ['visit', 'lantern', 'youtube', 'bilibili', 'xiaohongshu', 'github', 'x', 'instagram', 'tiktok', 'hackernews']

let ready
const ensure = () => (ready ||= sql`create table if not exists link_taps (
  name text not null, day date not null, taps integer not null default 0, primary key (name, day))`)
const h = v => createHash('sha256').update(String(v)).digest()

export default async function handler(req, res) {
  try {
    if (!(await limit(req, res, [[`links:ip:${clientIp(req)}`, 60, 600]]))) return
    if (req.method === 'GET') {
      const want = process.env.LINKS_KEY, got = (req.headers.authorization || '').replace(/^Bearer\s+/i, '')
      if (!want || !got || !timingSafeEqual(h(want), h(got))) return json(res, 401, { error: 'Key required' })
      await ensure()
      const rows = await sql`select name, day::text as day, taps from link_taps where day > current_date - 90 order by day, name`
      const totals = Object.fromEntries(NAMES.map(n => [n, 0]))
      for (const r of rows) totals[r.name] = (totals[r.name] || 0) + r.taps
      return json(res, 200, { days: 90, totals, daily: rows })
    }
    if (req.method !== 'POST') return json(res, 405, { error: 'GET or POST' })
    if (crossSite(req)) return json(res, 403, { error: 'Wrong site' })
    if (+(req.headers['content-length'] || 0) > 200) return json(res, 413, { error: 'Too large' })
    let body = await readBody(req).catch(() => null)
    if (typeof body === 'string') try { body = JSON.parse(body) } catch { body = null }
    if (!NAMES.includes(body?.to)) return json(res, 400, { error: 'Unknown link' })
    await ensure()
    await sql`insert into link_taps (name, day, taps) values (${body.to}, current_date, 1) on conflict (name, day) do update set taps = link_taps.taps + 1`
    res.statusCode = 204
    return res.end()
  } catch (e) {
    console.error(e)
    return json(res, 500, { error: 'Server error' })
  }
}
