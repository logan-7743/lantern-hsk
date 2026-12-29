// Chinese → English dictionary for tap-to-look-up (components/Lookup.jsx).
// Course words answer straight away from the track data. Everything else comes from public/dict/zh-en.v1.txt
// (built from CC-CEDICT by scripts/build-dict.mjs), fetched once on the first look-up and kept by the service worker.
// File format, one word per line:  词 <tab> pīnyīn <tab> gloss [<tab> pīnyīn <tab> gloss …]   (most common reading first)
import { WORD_BY_ID } from '../data/index'

export const DICT_URL = '/dict/zh-en.v1.txt'
export const HAN = /[\u3400-\u9fff]/
const MAXLEN = 8

let MAP = null, pending = null
export const dictLoaded = () => !!MAP

// Resolves true once the big dictionary is in memory, false if it could not be fetched (offline, or not built).
export function loadDict() {
  if (MAP) return Promise.resolve(true)
  pending ||= fetch(DICT_URL)
    .then(r => (r.ok ? r.text() : ''))
    .then(text => {
      // A missing file is answered with the app's index.html, which has no tab-separated first line.
      if (!HAN.test(text[0] || '') || text.indexOf('\t') < 0) throw new Error('no dictionary')
      const m = new Map()
      for (let i = 0; i < text.length;) {
        let j = text.indexOf('\n', i)
        if (j < 0) j = text.length
        const tab = text.indexOf('\t', i)
        if (tab > i && tab < j) m.set(text.slice(i, tab), text.slice(tab + 1, j)) // split into readings only when asked for
        i = j + 1
      }
      MAP = m
      return true
    })
    .catch(() => { pending = null; return false })
  return pending
}

const known = w => !!WORD_BY_ID[w] || !!MAP?.has(w)

// { w, readings: [{ p, e }], course?: the course word } or null when nothing is known about w (yet).
export function lookup(w) {
  const course = WORD_BY_ID[w]
  const readings = []
  if (course) readings.push({ p: course.p, e: course.e })
  const raw = MAP?.get(w)
  if (raw) {
    const f = raw.split('\t')
    for (let i = 0; i + 1 < f.length; i += 2) {
      // The course gloss was written for the lesson; keep the dictionary's other readings and its fuller gloss after it.
      if (course && readings.some(r => r.p.replace(/\s/g, '').toLowerCase() === f[i].toLowerCase() && r.e === f[i + 1])) continue
      readings.push({ p: f[i], e: f[i + 1], dict: !!course })
    }
  }
  return readings.length ? { w, readings, course } : null
}

// The word that covers position i of text: the run of Chinese characters around i is split by longest match
// (the same rule the subtitle builder uses), so 请假 is found whether 请 or 假 was tapped.
export function wordAt(text, i) {
  if (!HAN.test(text[i] || '')) return null
  let a = i, b = i + 1
  while (a > 0 && HAN.test(text[a - 1])) a--
  while (b < text.length && HAN.test(text[b])) b++
  for (let k = a; k < b;) {
    let len = 1
    for (let L = Math.min(MAXLEN, b - k); L > 1; L--) if (known(text.slice(k, k + L))) { len = L; break }
    if (i < k + len) return { w: text.slice(k, k + len), start: k }
    k += len
  }
  return null
}
