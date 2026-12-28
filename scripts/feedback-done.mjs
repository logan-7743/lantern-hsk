// Mark feedback notes as done once they are built.  node --env-file=.env.local scripts/feedback-done.mjs <text to match> [more…]
// Each argument matches open notes whose text contains it (case-insensitive). The app picks the change up on its next sync.
import { neon } from '@neondatabase/serverless'
const sql = neon(process.env.DATABASE_URL)
const needles = process.argv.slice(2).map(s => s.toLowerCase())
if (!needles.length) { console.log('Give some text from each note to mark done.'); process.exit(1) }
for (let attempt = 0; attempt < 4; attempt++) {
  const [row] = await sql`select data, version from lantern_state where id = 'me'`
  const now = Date.now()
  const hit = []
  const feedback = (row.data.feedback || []).map(n => {
    if (n.done || n.deleted || !needles.some(x => n.text.toLowerCase().includes(x))) return n
    hit.push(n.text)
    return { ...n, done: true, u: now }
  })
  if (!hit.length) { console.log('No open notes matched.'); break }
  // Same optimistic check the app's sync uses, so a phone syncing at the same moment is not overwritten.
  const out = await sql`update lantern_state set data = jsonb_set(data, '{feedback}', ${JSON.stringify(feedback)}::jsonb), version = version + 1, updated_at = now()
                        where id = 'me' and version = ${row.version} returning version`
  if (out.length) { hit.forEach(t => console.log('✓', t.slice(0, 70))); break }
}
