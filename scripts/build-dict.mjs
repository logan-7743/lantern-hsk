// Build the look-up dictionary the app fetches on the first tapped character: public/dict/zh-en.v1.txt
//
//   curl -L -o /tmp/cedict.txt.gz https://www.mdbg.net/chinese/export/cedict/cedict_1_0_ts_utf-8_mdbg.txt.gz
//   node scripts/build-dict.mjs /tmp/cedict.txt.gz
//
// Source: CC-CEDICT (https://cc-cedict.org), licence CC BY-SA 4.0. The output is a trimmed copy (simplified characters,
// tone-marked pinyin, the first few senses), so it carries the same licence; it is not committed to this repo.
// scripts/subs/glossary.mjs (hand-written glosses for particles and very common words) is laid over the top.
//
// Output, one word per line:  词 <tab> pīnyīn <tab> gloss [<tab> pīnyīn <tab> gloss …]   (most common reading first)
import { mkdirSync, readFileSync, writeFileSync } from 'node:fs'
import { gunzipSync } from 'node:zlib'
import { pinyin } from 'pinyin-pro'
import GLOSSARY from './subs/glossary.mjs'

const src = process.argv[2]
if (!src) { console.error('usage: node scripts/build-dict.mjs <cedict file (.txt or .txt.gz)>'); process.exit(1) }
const buf = readFileSync(src)
const text = (src.endsWith('.gz') ? gunzipSync(buf) : buf).toString('utf8')

const MARKS = { a: 'āáǎà', e: 'ēéěè', i: 'īíǐì', o: 'ōóǒò', u: 'ūúǔù', ü: 'ǖǘǚǜ' }
// "lu:4" -> "lǜ", "hao3" -> "hǎo", "de5" -> "de". The mark goes on a or e, the o of ou, otherwise the last vowel.
function mark(syl) {
  const m = syl.match(/^([A-Za-zü:]+)([1-5])$/)
  if (!m) return syl
  const s = m[1].replace(/u:/g, 'ü').replace(/U:/g, 'Ü'), t = +m[2]
  if (t === 5) return s
  const low = s.toLowerCase()
  let k = low.search(/[ae]/)
  if (k < 0) k = low.indexOf('ou')
  if (k < 0) for (let j = low.length - 1; j >= 0; j--) if ('iouü'.includes(low[j])) { k = j; break }
  if (k < 0) return s
  const up = s[k] !== low[k], v = MARKS[low[k]][t - 1]
  return s.slice(0, k) + (up ? v.toUpperCase() : v) + s.slice(k + 1)
}
// Syllables are joined into one word, as the course data does; an apostrophe keeps xī'ān apart from xiān.
const joinPinyin = raw => raw.split(' ').map(mark).map((s, k) => (!k ? s : /^\p{Lu}/u.test(s) ? ' ' + s : /^[aeoāáǎàēéěèōóǒò]/.test(s) ? "'" + s : s)).join('')
const flat = p => p.normalize('NFD').replace(/[\u0300-\u036f]/g, '').replace(/[^a-zü]/gi, '').toLowerCase()

const NOISE = /^(CL:|variant of|old variant of|erhua variant of|Japanese variant of|also written|also pr\.|see also|see |abbr\. for |Taiwan pr\.)/
function gloss(defs) {
  // Pinyin inside a gloss ("see 你好[ni3 hao3]") gets tone marks; traditional|simplified pairs keep the simplified form.
  const clean = defs.map(d => d.replace(/\s*\(?Taiwan pr\. \[[^\]]+\]\)?/g, '').replace(/^\((bound form|literary|coll\.|dialect)\) /, '').replace(/\[([^\]]+)\]/g, (_, p) => ` (${joinPinyin(p)})`).replace(/[\u3400-\u9fff]+\|([\u3400-\u9fff]+)/g, '$1').trim()).filter(Boolean)
  const main = clean.filter(d => !NOISE.test(d))
  const use = main.length ? main : clean
  let out = ''
  for (const d of use.slice(0, 4)) {
    const next = out ? `${out}; ${d}` : d
    if (out && next.length > 80) break
    out = next
  }
  return out.length > 110 ? out.slice(0, 107) + '…' : out
}

const dict = new Map() // word -> [{ p, e, proper }]
const ONLY_HAN = /^[\u3400-\u9fff]{1,8}$/
let lines = 0
for (const line of text.split('\n')) {
  if (!line || line[0] === '#') continue
  const m = line.match(/^\S+ (\S+) \[([^\]]+)\] \/(.+)\/\s*$/)
  if (!m || !ONLY_HAN.test(m[1])) continue
  lines++
  const e = gloss(m[3].split('/'))
  if (!e) continue
  const p = joinPinyin(m[2])
  const list = dict.get(m[1]) || []
  const same = list.find(r => r.p === p)
  if (same) {
    // Two entries with one reading (often a variant-character entry beside the real one): the real gloss wins.
    if (NOISE.test(same.e) && !NOISE.test(e)) same.e = e
    else if (!NOISE.test(e) && same.e.length + e.length < 100 && !same.e.includes(e)) same.e += '; ' + e
  }
  else list.push({ p, e, proper: /^[A-ZĀÁǍÀĒÉĚÈŌÓǑÒ]/.test(p) })
  dict.set(m[1], list)
}

// Long proper names (counties, people, organisations) are a third of the file and are rarely what a learner taps.
for (const [w, list] of dict) if (w.length >= 4 && list.every(r => r.proper)) dict.delete(w)

// Most common reading first: the one pinyin-pro gives for the word on its own; names and surnames last.
const FIRST = { 得: 'de' } // where the commonest reading is not the one pinyin-pro gives for the character alone
for (const [w, list] of dict) {
  if (list.length < 2) continue
  const usual = flat(pinyin(w, { type: 'array' }).join('')), tone = pinyin(w, { type: 'array' }).join('').toLowerCase()
  const rank = r => (r.p === FIRST[w] ? -9 : 0) + (r.proper ? 4 : 0) + (/^used in |^variant of |^old variant of /.test(r.e) ? 3 : 0) + (r.p.toLowerCase() === tone ? 0 : flat(r.p) === usual ? 1 : 2)
  list.sort((a, b) => rank(a) - rank(b))
}

// Hand-written glosses read better for particles (了, 吧, 把 …): they become the first reading.
for (const [w, [p, e]] of Object.entries(GLOSSARY)) {
  const list = (dict.get(w) || []).filter(r => r.p !== p)
  dict.set(w, [{ p, e }, ...list])
}

const out = [...dict].map(([w, list]) => [w, ...list.slice(0, 3).flatMap(r => [r.p, r.e.replace(/[\t\n]/g, ' ')])].join('\t')).join('\n')
mkdirSync('public/dict', { recursive: true })
writeFileSync('public/dict/zh-en.v1.txt', out)
console.log(`public/dict/zh-en.v1.txt: ${dict.size} words from ${lines} CC-CEDICT entries, ${(Buffer.byteLength(out) / 1e6).toFixed(1)} MB`)
