// Do new people get to a grade, and do they come back?  node --env-file=.env.local scripts/stats.mjs [--json]
// Totals only: no emails or account ids are printed. The owner is not counted, and deleted accounts are gone from here too.
import { neon } from '@neondatabase/serverless'
const sql = neon(process.env.DATABASE_URL)

const users = await sql`select u.id, u.created_at, (now() at time zone 'utc')::date - (u.created_at at time zone 'utc')::date as age,
  coalesce((select array_agg(a.day - (u.created_at at time zone 'utc')::date) from active_days a where a.user_id = u.id), '{}') as days,
  coalesce((select bool_or(a.studied) from active_days a where a.user_id = u.id), false) as studied,
  (select extract(epoch from m.at - u.created_at) / 60 from milestones m where m.user_id = u.id and m.name = 'message') as message,
  (select extract(epoch from m.at - u.created_at) / 60 from milestones m where m.user_id = u.id and m.name = 'grade') as grade,
  (select extract(epoch from m.at - u.created_at) / 60 from milestones m where m.user_id = u.id and m.name = 'lesson') as lesson,
  (select s.data->'welcome'->>'pick' from lantern_state s where s.id = u.id) as pick
  from users u`

if (process.argv.includes('--json')) {
  const back = (from, to) => { const ready = users.filter(u => u.age > to); return { n: ready.filter(u => u.days.some(d => d >= from && d <= to)).length, of: ready.length } }
  const count = f => users.filter(f).length
  console.log(JSON.stringify({ accounts: users.length, week: count(u => u.age < 7), message: count(u => u.message != null), grade: count(u => u.grade != null), lesson: count(u => u.lesson != null),
    studied: count(u => u.studied), back: { day: back(1, 1), week: back(7, 13), month: back(30, 36) } }))
  process.exit()
}

if (!users.length) { console.log('No accounts yet (yours is not counted).'); process.exit() }
const pct = (n, of) => (of ? `${n} of ${of} (${Math.round((100 * n) / of)}%)` : 'too early to say')
const median = xs => { const s = xs.toSorted((a, b) => a - b), k = s.length >> 1; return s.length % 2 ? s[k] : (s[k - 1] + s[k]) / 2 }
const line = (label, value) => console.log(`  ${label.padEnd(34)}${value}`)
const has = k => users.filter(u => u[k] != null)

console.log('\nNew accounts')
line('All time', users.length)
line('Last 7 days', users.filter(u => u.age < 7).length)
const picks = Object.entries(Object.groupBy(users.filter(u => u.pick), u => u.pick)).map(([k, v]) => `${k} ${v.length}`)
if (picks.length) line('Answer on the welcome screen', picks.join(', '))

console.log('\nGetting started')
line('Sent a message', pct(has('message').length, users.length))
line('Got a grade', pct(has('grade').length, users.length))
if (has('grade').length) line('  typical time to first grade', `${Math.round(median(has('grade').map(u => +u.grade)))} min after signing up`)
line('Finished a lesson', pct(has('lesson').length, users.length))
line('Studied at all', pct(users.filter(u => u.studied).length, users.length))

// Only people whose whole window has passed are counted, so a recent sign-up never drags a number down.
console.log('\nComing back')
for (const [label, from, to] of [['The next day', 1, 1], ['After a week (day 7 to 13)', 7, 13], ['After a month (day 30 to 36)', 30, 36]]) {
  const ready = users.filter(u => u.age > to)
  line(label, pct(ready.filter(u => u.days.some(d => d >= from && d <= to)).length, ready.length))
}
console.log('\nThe bar before promoting Lantern widely: about 1 in 4 back after a week.\n')
