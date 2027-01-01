// Stroke-order data for the writing pad (components/Writing.jsx): one small file per character, /strokes/<code point>.json.
// The files are unmodified copies from the hanzi-writer-data package (Make Me a Hanzi, Arphic Public License), renamed so
// the address is plain ASCII. Only the characters this app teaches are published, about 1 in 11 of the package.
import { copyFileSync, existsSync, mkdirSync, readFileSync } from 'node:fs'
import { dirname, join } from 'node:path'
import { createRequire } from 'node:module'
import everyday from '../src/data/tracks/everyday.js'
import food from '../src/data/tracks/food.js'
import travel from '../src/data/tracks/travel.js'
import business from '../src/data/tracks/business.js'
import social from '../src/data/tracks/social.js'
import culture from '../src/data/tracks/culture.js'
import school from '../src/data/tracks/school.js'
import FAMILIES from '../src/data/families.js'

const require = createRequire(import.meta.url)
const DATA = dirname(require.resolve('hanzi-writer-data/package.json'))
const WRITER = join(dirname(require.resolve('hanzi-writer')), '..')
const file = c => join(DATA, `${c}.json`)

const words = [...[everyday, food, travel, business, social, culture, school].flatMap(t => t.units.flatMap(u => u.words.map(w => w[0]))), ...FAMILIES.flatMap(f => f[2].map(w => w[0]))]
export const strokeChars = [...new Set(words.join('').match(/[\u3400-\u9fff]/g))]
export const missingStrokes = strokeChars.filter(c => !existsSync(file(c)))

// For `vite build`: put them in the output folder, with the licences they come under.
export function copyStrokes(out) {
  const dir = join(out, 'strokes')
  mkdirSync(dir, { recursive: true })
  for (const c of strokeChars) if (!missingStrokes.includes(c)) copyFileSync(file(c), join(dir, `${c.codePointAt(0).toString(16)}.json`))
  copyFileSync(join(DATA, 'ARPHICPL.TXT'), join(dir, 'ARPHICPL.TXT'))
  copyFileSync(join(WRITER, 'LICENSE'), join(dir, 'HANZI-WRITER-LICENSE.txt'))
  return strokeChars.length - missingStrokes.length
}
// For `vite dev`: serve them straight from the package.
export function strokesMiddleware(req, res, next) {
  const hex = req.url.match(/^\/strokes\/([0-9a-f]{4,5})\.json$/)?.[1]
  const c = hex && String.fromCodePoint(parseInt(hex, 16))
  if (!c || !strokeChars.includes(c) || !existsSync(file(c))) return next()
  res.setHeader('content-type', 'application/json')
  res.end(readFileSync(file(c)))
}
