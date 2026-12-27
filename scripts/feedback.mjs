// Print the feedback notes saved in the app (synced to Neon).  node --env-file=.env.local scripts/feedback.mjs [--all]
import { neon } from '@neondatabase/serverless'
const sql = neon(process.env.DATABASE_URL)
const all = process.argv.includes('--all')
const [row] = await sql`select data->'feedback' as fb, updated_at from lantern_state where id = 'me'`
const notes = (row?.fb || []).filter(n => !n.deleted && (all || !n.done))
if (!notes.length) console.log(all ? 'No notes yet.' : 'No open notes.')
for (const n of notes) {
  const when = new Date(n.t).toLocaleString('en-US', { month: 'short', day: 'numeric', hour: 'numeric', minute: '2-digit' })
  console.log(`${n.done ? '✓' : '•'} [${n.kind}] ${when} · ${n.device}${n.where ? ` · ${n.where}` : ''}\n  ${n.text.replace(/\n/g, '\n  ')}\n`)
}
