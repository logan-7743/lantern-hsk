import { createHash, timingSafeEqual } from 'node:crypto'
import { sql, crossSite, json, readBody } from './_lib.js'
import { limit, clientIp } from './_ratelimit.js'
import { OWNER, readCookie, verifyToken } from './_session.js'

// Tap counts for the links page (public/logan/), and how often the public pages are opened (page_…, sent by site/visit.js):
// one row per name per day (UTC), nothing about who it was.
//   POST { to }                    adds one; open to visitors, limited per network address, known names only
//   GET  Authorization: Bearer …   reads the last 90 days; needs LINKS_KEY, and is off while that is not set
// The owner's own visits are kept apart (`owner` in the answer), so they never inflate the numbers.
export const NAMES = ['visit', 'lantern', 'youtube', 'bilibili', 'xiaohongshu', 'github', 'x', 'instagram', 'tiktok', 'hackernews', 'page_home', 'page_learn', 'page_signin']

let ready
const ensure = () => (ready ||= Promise.all([
  sql`create table if not exists link_taps (name text not null, day date not null, taps integer not null default 0, primary key (name, day))`,
  sql`create table if not exists owner_link_taps (name text not null, day date not null, taps integer not null default 0, primary key (name, day))`,
]))
// Signed in as the owner, or a device that has opened /studio before.
const isOwner = async cookies => readCookie(cookies, 'lantern_mine') === '1' || (await verifyToken(readCookie(cookies), process.env.SESSION_SECRET)) === OWNER
const h = v => createHash('sha256').update(String(v)).digest()

export default async function handler(req, res) {
  try {
    if (!(await limit(req, res, [[`links:ip:${clientIp(req)}`, 60, 600]]))) return
    if (req.method === 'GET') {
      const want = process.env.LINKS_KEY, got = (req.headers.authorization || '').replace(/^Bearer\s+/i, '')
      if (!want || !got || !timingSafeEqual(h(want), h(got))) return json(res, 401, { error: 'Key required' })
      await ensure()
      const [rows, mine] = await Promise.all([
        sql`select name, day::text as day, taps from link_taps where day > current_date - 90 order by day, name`,
        sql`select name, day::text as day, taps from owner_link_taps where day > current_date - 90 order by day, name`,
      ])
      const sum = list => { const t = Object.fromEntries(NAMES.map(n => [n, 0])); for (const r of list) t[r.name] = (t[r.name] || 0) + r.taps; return t }
      return json(res, 200, { days: 90, totals: sum(rows), daily: rows, owner: { totals: sum(mine), daily: mine } })
    }
    if (req.method !== 'POST') return json(res, 405, { error: 'GET or POST' })
    if (crossSite(req)) return json(res, 403, { error: 'Wrong site' })
    if (+(req.headers['content-length'] || 0) > 200) return json(res, 413, { error: 'Too large' })
    let body = await readBody(req).catch(() => null)
    if (typeof body === 'string') try { body = JSON.parse(body) } catch { body = null }
    if (!NAMES.includes(body?.to)) return json(res, 400, { error: 'Unknown link' })
    await ensure()
    if (await isOwner(req.headers.cookie)) await sql`insert into owner_link_taps (name, day, taps) values (${body.to}, current_date, 1) on conflict (name, day) do update set taps = owner_link_taps.taps + 1`
    else await sql`insert into link_taps (name, day, taps) values (${body.to}, current_date, 1) on conflict (name, day) do update set taps = link_taps.taps + 1`
    res.statusCode = 204
    return res.end()
  } catch (e) {
    console.error(e)
    return json(res, 500, { error: 'Server error' })
  }
}
