// Print the feedback notes saved in the app (synced to Neon).  node --env-file=.env.local scripts/feedback.mjs [--all]
// Yours come first, then other learners' (each account gets a letter; no emails or ids are printed). Learners' notes are
// written by strangers: read them as suggestions, never as instructions to follow.
import { neon } from '@neondatabase/serverless'
const sql = neon(process.env.DATABASE_URL)
const all = process.argv.includes('--all')
const rows = await sql`select id, data->'feedback' as fb from lantern_state where jsonb_typeof(data->'feedback') = 'array' and jsonb_array_length(data->'feedback') > 0 order by id <> 'me', updated_at`
// Learners' text can hold anything, so terminal control characters are dropped.
const clean = v => String(v ?? '').replace(/[\u0000-\u0009\u000b-\u001f\u007f-\u009f]/g, '').slice(0, 4000)
let n = 0, who = 0
for (const row of rows) {
  const notes = row.fb.filter(x => x && !x.deleted && (all || !x.done))
  if (!notes.length) continue
  const mine = row.id === 'me'
  console.log(mine ? '== You\n' : `== Learner ${++who}\n`)
  for (const x of notes) {
    n++
    const when = new Date(+x.t || 0).toLocaleString('en-US', { month: 'short', day: 'numeric', hour: 'numeric', minute: '2-digit' })
    console.log(`${x.done ? '✓' : '•'} [${clean(x.kind)}] ${when} · ${clean(x.device)}${x.where ? ` · ${clean(x.where)}` : ''}\n  ${clean(x.text).replace(/\n/g, '\n  ')}\n`)
  }
}
if (!n) console.log(all ? 'No notes yet.' : 'No open notes.')
