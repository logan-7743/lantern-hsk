import { sql } from './_lib.js'

// Fixed-window rate limits kept in Postgres, so they hold across every serverless instance.
let ready
const ensure = () => (ready ||= sql`create table if not exists rate_limits (
  key text primary key, window_start timestamptz not null, count integer not null)`)

export const clientIp = req =>
  String(req.headers['x-forwarded-for'] || req.headers['x-real-ip'] || 'unknown').split(',')[0].trim()

// Counts this request against `key`; returns { ok, retryAfter } (seconds until the window resets).
export async function hit(key, limit, windowSec) {
  await ensure()
  const [r] = await sql`
    insert into rate_limits (key, window_start, count) values (${key}, now(), 1)
    on conflict (key) do update set
      count = case when rate_limits.window_start < now() - make_interval(secs => ${windowSec}) then 1 else rate_limits.count + 1 end,
      window_start = case when rate_limits.window_start < now() - make_interval(secs => ${windowSec}) then now() else rate_limits.window_start end
    returning count, extract(epoch from (window_start + make_interval(secs => ${windowSec}) - now()))::int as left`
  return { ok: r.count <= limit, retryAfter: Math.max(1, r.left) }
}

// Apply several limits; on the first one exceeded, answers 429 and returns false.
export async function limit(req, res, rules) {
  for (const [key, max, windowSec] of rules) {
    const r = await hit(key, max, windowSec)
    if (!r.ok) {
      res.statusCode = 429
      res.setHeader('retry-after', String(r.retryAfter))
      res.setHeader('content-type', 'application/json')
      res.end(JSON.stringify({ error: 'Too many requests, slow down', retryAfter: r.retryAfter }))
      return false
    }
  }
  return true
}
