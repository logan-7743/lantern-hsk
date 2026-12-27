// Offline tokenizer for smart subtitles (used by build-subs.mjs and vtt-to-subs.mjs; never shipped to the browser).
// Longest-match segmentation against: the course word list (src/data/tracks), extra vocab passed in (e.g. a Theater
// episode's own vocab), and scripts/subs/glossary.mjs (hand-written glosses for common words outside the course).
// Pinyin: curated dictionary pinyin first; pinyin-pro (devDependency) fills gaps and handles 一/不 tone changes in context.
import { readdirSync, writeFileSync } from 'node:fs'
import { resolve } from 'node:path'
import { pathToFileURL } from 'node:url'
import { pinyin } from 'pinyin-pro'
import GLOSSARY from './glossary.mjs'

const load = async p => (await import(pathToFileURL(resolve(p)).href)).default

// { 汉字: { p, e, hsk, course: true } } from every track, first occurrence wins (same rule as src/data/index.js).
export async function courseDict() {
  const dict = {}
  for (const f of readdirSync('src/data/tracks').filter(f => f.endsWith('.js'))) {
    const t = await load(`src/data/tracks/${f}`)
    for (const u of t.units) for (const [h, p, e] of u.words) dict[h] ||= { p, e, hsk: u.level, course: true }
  }
  return dict
}

const PUNCT = /^[\s，。！？、；：“”‘’（）《》…—\-·,.!?;:'"()\[\]【】~～]+$/
const HAN = /\p{Script=Han}/u
const MAXLEN = 6

export function makeTokenizer(course, extra = {}) {
  // Precedence: per-source vocab (written for that context) > course word list > glossary; HSK level from the course list.
  const dict = { ...GLOSSARY_DICT(), ...course }
  for (const [h, v] of Object.entries(extra)) dict[h] = { ...dict[h], ...v }
  const unknown = new Map()
  function tokenize(text) {
    const chars = [...text]
    // Context pinyin per Han character (one pinyin-pro call per run of Han characters, with 一/不 tone changes).
    const pyAt = []
    for (let i = 0; i < chars.length;) {
      if (!HAN.test(chars[i])) { i++; continue }
      let j = i
      while (j < chars.length && HAN.test(chars[j])) j++
      pinyin(chars.slice(i, j).join(''), { type: 'array', toneSandhi: true }).forEach((py, k) => { pyAt[i + k] = py })
      i = j
    }
    const out = []
    let i = 0
    while (i < chars.length) {
      const c = chars[i]
      if (!HAN.test(c)) {
        // Punctuation, latin, digits: one plain token per run.
        let j = i
        while (j < chars.length && !HAN.test(chars[j])) j++
        out.push({ t: chars.slice(i, j).join('') })
        i = j
        continue
      }
      let hit = null, len = 1
      for (let L = Math.min(MAXLEN, chars.length - i); L >= 1; L--) {
        const w = chars.slice(i, i + L).join('')
        if (dict[w]) { hit = dict[w]; len = L; break }
      }
      const w = chars.slice(i, i + len).join('')
      const ctx = pyAt.slice(i, i + len).join(' ')
      if (!hit) unknown.set(w, (unknown.get(w) || 0) + 1)
      // Dictionary pinyin is curated (neutral tones etc.); for 一 and 不 alone, context sandhi is more useful.
      const p = hit?.p && !/^[一不]$/.test(w) ? hit.p : ctx
      const tok = { t: w, p }
      if (hit?.e) tok.e = hit.e
      if (hit?.hsk) tok.hsk = hit.hsk
      out.push(tok)
      i += len
    }
    return out
  }
  return { tokenize, unknown }
}

let gd
function GLOSSARY_DICT() {
  if (gd) return gd
  gd = {}
  for (const [h, v] of Object.entries(GLOSSARY)) {
    const [p, e, hsk] = v
    gd[h] = { p, e, ...(hsk ? { hsk } : {}) }
  }
  return gd
}

export const isPunct = t => PUNCT.test(t)

// public/subs/index.json lists the ids that have a subtitle file, so the app never requests a missing one.
export function writeIndex() {
  const ids = readdirSync('public/subs').filter(f => f.endsWith('.json') && f !== 'index.json').map(f => f.slice(0, -5)).sort()
  writeFileSync('public/subs/index.json', JSON.stringify({ ids }))
  return ids
}
