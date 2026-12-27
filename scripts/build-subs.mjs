// Build smart-subtitle files for Theater episodes: public/subs/<episodeId>.json
//
//   node scripts/build-subs.mjs            # all episodes
//   node scripts/build-subs.mjs --unknown  # also list tokens with no gloss (add them to scripts/subs/glossary.mjs)
//
// Each file: { id, kind: 'theater', cues: [{ i, s, zh, py, en, tokens: [{ t, p?, e?, hsk? }] }] }.
// Theater lines are driven by the player's beat index, so cues carry no start/end times.
import { mkdirSync, readdirSync, writeFileSync } from 'node:fs'
import { resolve } from 'node:path'
import { pathToFileURL } from 'node:url'
import { courseDict, makeTokenizer, writeIndex } from './subs/tokenize.mjs'

const showUnknown = process.argv.includes('--unknown')
const course = await courseDict()
const files = readdirSync('src/data/episodes').filter(f => f.endsWith('.js') && f !== 'index.js')
mkdirSync('public/subs', { recursive: true })
const allUnknown = new Map()
for (const f of files) {
  const ep = (await import(pathToFileURL(resolve('src/data/episodes', f)).href)).default
  const vocab = Object.fromEntries((ep.vocab || []).map(([h, p, e]) => [h, { p, e }]))
  const names = Object.fromEntries(ep.cast.map(c => [c.name, { p: c.py, e: `${c.py} (name)` }]))
  const { tokenize, unknown } = makeTokenizer(course, { ...names, ...vocab })
  const castBy = Object.fromEntries(ep.cast.map(c => [c.id, c]))
  const cues = ep.scenes.flatMap(sc => sc.beats).map((b, i) => ({ i, s: castBy[b.s]?.name, zh: b.zh, py: b.py, en: b.en, tokens: tokenize(b.zh) }))
  writeFileSync(`public/subs/${ep.id}.json`, JSON.stringify({ id: ep.id, kind: 'theater', cues }))
  for (const [w, n] of unknown) allUnknown.set(w, (allUnknown.get(w) || 0) + n)
  console.log(`${ep.id}: ${cues.length} cues, ${cues.reduce((a, c) => a + c.tokens.length, 0)} tokens, ${unknown.size} unglossed`)
}
console.log(`public/subs/index.json: ${writeIndex().length} ids`)
if (showUnknown && allUnknown.size) console.log('Unglossed:', [...allUnknown.keys()].join(' '))
