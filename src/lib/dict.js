// Chinese → English dictionary for tap-to-look-up (components/Lookup.jsx).
// Course words answer straight away from the track data. Everything else comes from public/dict/zh-en.v1.txt
// (built from CC-CEDICT by scripts/build-dict.mjs), fetched once on the first look-up and kept by the service worker.
// File format, one word per line:  词 <tab> pīnyīn <tab> gloss [<tab> pīnyīn <tab> gloss …]   (most common reading first)
import { WORD_BY_ID } from '../data/index'
import { NAMES, groupByPinyin, joinKnown } from './words'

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

const known = w => !!NAMES[w] || !!WORD_BY_ID[w] || !!MAP?.has(w)

// { w, readings: [{ p, e }], course?: the course word } or null when nothing is known about w (yet).
export function lookup(w) {
  if (NAMES[w]) return { w, readings: [NAMES[w]], name: true }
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

// Split a run of Chinese characters into words: the fewest pieces, with names and course words preferred, so
// 扔得到处都是 gives 到处 and not 得到. Between equal splits the longer first word wins.
export function splitRun(run) {
  const n = run.length, best = Array(n + 1)
  best[n] = { cost: 0, len: 0 }
  for (let k = n - 1; k >= 0; k--) {
    for (let L = Math.min(MAXLEN, n - k); L >= 1; L--) {
      const w = run.slice(k, k + L)
      if (L > 1 && !known(w)) continue
      const cost = best[k + L].cost + (L > 1 && (NAMES[w] || WORD_BY_ID[w]) ? 0.8 : 1)
      if (!best[k] || cost < best[k].cost - 1e-9) best[k] = { cost, len: L }
    }
  }
  const out = []
  for (let k = 0; k < n; k += best[k].len) out.push(run.slice(k, k + best[k].len))
  return out
}

// A story line as tappable words: [{ t, han, course?, name? }]. The line's own pinyin says where the words are; a group the
// dictionary does not have (天天来) is split again so that every piece has a meaning.
export function lineWords(zh, py) {
  const groups = (py && groupByPinyin(zh, py)) || zh.match(/[\u3400-\u9fff]+|[^\u3400-\u9fff]/g) || []
  return joinKnown(groups, w => !!NAMES[w] || !!WORD_BY_ID[w])
    .flatMap(g => (HAN.test(g) && !known(g) ? splitRun(g) : [g]))
    .map(t => ({ t, han: HAN.test(t), course: !!WORD_BY_ID[t], name: !!NAMES[t] }))
}

// The word that covers position i of text, so 请假 is found whether 请 or 假 was tapped.
export function wordAt(text, i) {
  if (!HAN.test(text[i] || '')) return null
  let a = i, b = i + 1
  while (a > 0 && HAN.test(text[a - 1])) a--
  while (b < text.length && HAN.test(text[b])) b++
  let k = a
  for (const w of splitRun(text.slice(a, b))) {
    if (i < k + w.length) return { w, start: k }
    k += w.length
  }
  return null
}
