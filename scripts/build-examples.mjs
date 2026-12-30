// Writes src/data/written.js: the practice sentences with punctuation and pinyin, for the examples on the word map.
// They are stored as bare tiles, and the public pages already write them out in full (site/build.mjs), so this uses the
// same code. Run it after adding or changing a sentence:  node scripts/build-examples.mjs
import { readdirSync, writeFileSync } from 'node:fs'
import { fullSentence } from '../site/build.mjs'

const dir = new URL('../src/data/tracks/', import.meta.url)
const tracks = await Promise.all(readdirSync(dir).sort().map(async f => (await import(new URL(f, dir))).default))
const all = new Map(tracks.flatMap(t => t.units.flatMap(u => u.sentences)).map(s => [s[0].join(''), fullSentence(s)]))
writeFileSync(new URL('../src/data/written.js', import.meta.url), `// Made by scripts/build-examples.mjs; do not edit by hand. Practice sentence tiles joined up -> [written out, pinyin].
export default {
${[...all].map(([k, { zh, py }]) => `  ${JSON.stringify(k)}: ${JSON.stringify([zh, py])},`).join('\n')}
}
`)
console.log(`${all.size} sentences`)
