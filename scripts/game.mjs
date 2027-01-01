// Copy the game into the app: public/game. Its drawings and voices go along but stay out of git.
//   node scripts/game.mjs /path/to/lantern-game
import { cpSync, existsSync, mkdirSync, rmSync } from 'node:fs'
const from = process.argv[2]?.replace(/\/$/, '')
if (!from || !existsSync(`${from}/src/main.js`)) { console.error('Usage: node scripts/game.mjs /path/to/lantern-game'); process.exit(1) }
// The street on foot (three.js, its own models) is not part of the app's copy yet.
const SKIP = /\/src\/(walk|world\/build|world\/people)\.js$/ // world/orders.js stays: the story's lines read it
rmSync('public/game', { recursive: true, force: true })
mkdirSync('public/game', { recursive: true })
// Never personal/ (one learner's own history): inside the app the game reads the signed-in learner's words instead.
for (const f of ['index.html', 'style.css', 'src', 'assets']) cpSync(`${from}/${f}`, `public/game/${f}`, { recursive: true, filter: p => !p.endsWith('.DS_Store') && !SKIP.test(p) })
console.log('✓ public/game')
