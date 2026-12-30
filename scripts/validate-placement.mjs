// Validate placement test files against docs/PLACEMENT_SPEC.md.
// Usage: node scripts/validate-placement.mjs [src/data/placement/food.js ...]
import { readdirSync } from 'node:fs'
import { resolve, join } from 'node:path'
import { pathToFileURL } from 'node:url'
import { pinyin } from 'pinyin-pro'

const dir = resolve('src/data/placement')
const quiet = process.argv.includes('--quiet') // errors only
const args = process.argv.slice(2).filter(a => a !== '--quiet')
const files = args.length
  ? args.map(f => resolve(f))
  : readdirSync(dir).filter(f => f.endsWith('.js') && f !== 'index.js').map(f => join(dir, f))

const strip = s => s.normalize('NFD').replace(/[̀-ͯ]/g, '').toLowerCase().replace(/[^a-z]/g, '')
const marks = s => s.normalize('NFC').toLowerCase().replace(/[^a-zāáǎàēéěèīíǐìōóǒòūúǔùǖǘǚǜü]/g, '')
const ref = zh => pinyin(zh, { type: 'string', toneType: 'symbol', nonZh: 'removed' })
const WANT = { meaning: 2, reverse: 2, listen: 3, reading: 2, cloze: 3 }
const SKILL = { meaning: 'vocab', reverse: 'vocab', listen: 'listening', reading: 'reading', cloze: 'grammar' }

let errors = 0, warnings = 0
const err = m => { errors++; console.log(`  ✗ ${m}`) }
const warn = m => { warnings++; if (!quiet) console.log(`  ! ${m}`) }

for (const file of files) {
  console.log(`\n${file.split('/').pop()}`)
  let t
  try { t = (await import(pathToFileURL(file).href + '?t=' + Date.now())).default }
  catch (e) { err('cannot import: ' + e.message); continue }
  if (!t?.track || !Array.isArray(t.items)) { err('needs { track, items: [] }'); continue }
  const tested = new Set()
  const answerPos = [0, 0, 0, 0]
  for (const lv of [2, 3, 4, 5]) {
    const items = t.items.filter(i => i.level === lv)
    for (const [type, n] of Object.entries(WANT)) {
      const c = items.filter(i => i.type === type).length
      if (c !== n) (c < n ? err : warn)(`level ${lv}: ${c} ${type} items (want ${n})`)
    }
  }
  t.items.forEach((it, k) => {
    const where = `item ${k} (L${it.level} ${it.type})`
    if (![2, 3, 4, 5].includes(it.level)) err(`${where}: level must be 2-5`)
    if (!WANT[it.type]) return err(`${where}: unknown type`)
    // Topic tracks (mix: 'topic') blank out a topic word, so their cloze items test vocabulary.
    const skill = t.mix === 'topic' && it.type === 'cloze' ? 'vocab' : SKILL[it.type]
    if (it.skill !== skill) err(`${where}: skill should be ${skill}`)
    if (!Array.isArray(it.options) || it.options.length !== 4) return err(`${where}: needs 4 options`)
    if (new Set(it.options).size !== 4) err(`${where}: duplicate options`)
    if (!(Number.isInteger(it.answer) && it.answer >= 0 && it.answer < 4)) return err(`${where}: bad answer index`)
    answerPos[it.answer]++
    const need = { meaning: ['zh', 'py'], reverse: ['en'], listen: ['audio'], reading: ['zh', 'q'], cloze: ['zh', 'en'] }[it.type]
    for (const f of need) if (!it[f]) err(`${where}: missing ${f}`)
    if (it.type === 'cloze' && (it.zh.match(/＿＿/g) || []).length !== 1) err(`${where}: zh must contain exactly one ＿＿`)
    const key = it.type === 'meaning' ? it.zh : it.type === 'reverse' ? it.options[it.answer] : null
    if (key) { if (tested.has(key)) warn(`${where}: ${key} tested twice`); tested.add(key) }
    if (it.type === 'meaning' && it.py) {
      const r = ref(it.zh)
      if (strip(r) !== strip(it.py)) err(`${where}: ${it.zh} "${it.py}" syllables differ from "${r}"`)
      else if (marks(r) !== marks(it.py)) warn(`${where}: ${it.zh} "${it.py}" tones differ from "${r}"`)
    }
  })
  const total = answerPos.reduce((a, b) => a + b, 0)
  if (total && Math.max(...answerPos) > total * 0.4) warn(`answer positions unbalanced: ${answerPos.join('/')}`)
  console.log(`  ${t.items.length} items · answers at positions ${answerPos.join('/')}`)
}
console.log(`\n${errors} error(s), ${warnings} warning(s)`)
process.exit(errors ? 1 : 0)
