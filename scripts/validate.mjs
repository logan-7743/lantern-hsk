// Validate track content files against docs/CONTENT_SPEC.md.
// Usage: node scripts/validate.mjs [src/data/tracks/food.js ...]   (default: all tracks)
// Errors = must fix. Warnings = pinyin disagrees with pinyin-pro (often a polyphone; check by hand).
import { readdirSync } from 'node:fs'
import { resolve, join } from 'node:path'
import { pathToFileURL } from 'node:url'
import { pinyin } from 'pinyin-pro'

const dir = resolve('src/data/tracks')
const quiet = process.argv.includes('--quiet') // errors only
const args = process.argv.slice(2).filter(a => a !== '--quiet')
const files = args.length
  ? args.map(f => resolve(f))
  : readdirSync(dir).filter(f => f.endsWith('.js') && f !== 'index.js').map(f => join(dir, f))

const strip = s => s.normalize('NFD').replace(/[̀-ͯ]/g, '').toLowerCase().replace(/ü/g, 'u').replace(/[^a-z]/g, '')
const marks = s => s.normalize('NFC').toLowerCase().replace(/[^a-zāáǎàēéěèīíǐìōóǒòūúǔùǖǘǚǜü]/g, '')
const ref = zh => pinyin(zh, { type: 'string', toneType: 'symbol', nonZh: 'removed' })
const PUNCT = /[，。！？、；：,.!?;:“”"'（）()…·\s]/

let errors = 0, warnings = 0
const err = (f, m) => { errors++; console.log(`  ✗ ${m}`) }
const warn = (f, m) => { warnings++; if (!quiet) console.log(`  ! ${m}`) }

for (const file of files) {
  console.log(`\n${file.split('/').pop()}`)
  let t
  try { t = (await import(pathToFileURL(file).href + '?t=' + Date.now())).default }
  catch (e) { err(file, 'cannot import: ' + e.message); continue }
  for (const k of ['id', 'zh', 'title', 'blurb', 'speakers', 'units', 'stories']) if (!t?.[k]) err(file, `missing ${k}`)
  if (!t?.units) continue
  const seen = new Set(), unitIds = new Set()
  if (t.units.length !== 8) warn(file, `${t.units.length} units (want 8)`)
  t.units.forEach((u, ui) => {
    const where = `unit ${u.id ?? ui}`
    if (!u.id || unitIds.has(u.id)) err(file, `${where}: missing/duplicate id`); unitIds.add(u.id)
    if (![3, 4, 5].includes(u.level)) err(file, `${where}: level must be 3, 4 or 5`)
    if (ui > 0 && u.level < t.units[ui - 1].level) err(file, `${where}: units must be ordered by level`)
    if (!u.tip?.title || !u.tip?.body || !(u.tip?.examples?.length >= 1)) err(file, `${where}: tip needs title, body, examples`)
    u.tip?.examples?.forEach(ex => { if (!Array.isArray(ex) || ex.length !== 3) err(file, `${where}: tip example must be [zh, py, en]`) })
    if (u.words?.length !== 12) warn(file, `${where}: ${u.words?.length} words (want 12)`)
    u.words?.forEach(w => {
      if (!Array.isArray(w) || w.length !== 3 || w.some(x => typeof x !== 'string' || !x)) return err(file, `${where}: bad word ${JSON.stringify(w)}`)
      const [h, p] = w
      if (seen.has(h)) err(file, `${where}: duplicate word ${h} in track`); seen.add(h)
      if (/\d/.test(p)) err(file, `${where}: ${h} pinyin uses tone numbers: ${p}`)
      const r = ref(h)
      if (strip(r) !== strip(p)) err(file, `${where}: ${h} "${p}" — syllables differ from reference "${r}"`)
      else if (marks(r) !== marks(p)) warn(file, `${where}: ${h} "${p}" — tones differ from reference "${r}"`)
    })
    if (u.sentences?.length !== 5) warn(file, `${where}: ${u.sentences?.length} sentences (want 5)`)
    u.sentences?.forEach(s => {
      if (!Array.isArray(s) || !Array.isArray(s[0]) || typeof s[1] !== 'string') return err(file, `${where}: bad sentence ${JSON.stringify(s)}`)
      const toks = s[0]
      if (toks.length < 3 || toks.length > 9) warn(file, `${where}: sentence has ${toks.length} tokens: ${toks.join('')}`)
      if (toks.some(x => !x || PUNCT.test(x))) err(file, `${where}: punctuation/empty token in ${toks.join('|')}`)
      if (!toks.some(x => u.words?.some(w => toks.join('').includes(w[0])))) warn(file, `${where}: sentence uses no unit word: ${toks.join('')}`)
    })
  })
  const storyIds = new Set()
  if (t.stories?.length < 4) warn(file, `${t.stories?.length} stories (want 6)`)
  t.stories?.forEach((s, si) => {
    const where = `story ${s.id ?? si}`
    if (!s.id || storyIds.has(s.id)) err(file, `${where}: missing/duplicate id`); storyIds.add(s.id)
    for (const k of ['title', 'zh', 'items']) if (!s[k]) err(file, `${where}: missing ${k}`)
    if (![3, 4, 5].includes(s.level)) err(file, `${where}: level must be 3, 4 or 5`)
    const qs = s.items?.filter(i => i.q) ?? []
    if (qs.length < 2) warn(file, `${where}: only ${qs.length} questions`)
    s.items?.forEach((it, ii) => {
      if (it.q) {
        if (!Array.isArray(it.options) || it.options.length < 2 || !(it.answer >= 0 && it.answer < it.options.length))
          err(file, `${where} item ${ii}: bad question`)
        return
      }
      for (const k of ['s', 'zh', 'py', 'en']) if (!it[k]) err(file, `${where} item ${ii}: missing ${k}`)
      if (it.s && !t.speakers?.[it.s]) err(file, `${where}: speaker ${it.s} not in speakers`)
      if (it.zh && it.py) {
        const r = ref(it.zh)
        if (strip(r) !== strip(it.py)) warn(file, `${where} item ${ii}: pinyin syllables differ\n      zh:  ${it.zh}\n      py:  ${it.py}\n      ref: ${r}`)
      }
    })
  })
}
console.log(`\n${errors} error(s), ${warnings} warning(s)`)
process.exit(errors ? 1 : 0)
