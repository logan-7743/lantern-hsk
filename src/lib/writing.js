// Handwriting practice: which characters to write next, and when each one comes back. The pad is components/Writing.jsx.
import FAMILIES from '../data/families'
import { UNIQUE_WORDS } from '../data/index'
import { plain } from './words'

const DAY = 864e5
const GAP = [0, 1, 3, 7, 16, 35, 70] // days until the next look, by how many times in a row it was written from memory

const POOL = new Map(UNIQUE_WORDS.map(w => [w.h, w]))
for (const [, , ws] of FAMILIES) for (const [h, p, e] of ws) if (!POOL.has(h)) POOL.set(h, { h, p, e })
const byChar = new Map() // character -> the words it is in, course words first
for (const w of POOL.values()) for (const c of new Set(w.h.match(/[\u3400-\u9fff]/g))) byChar.set(c, [...(byChar.get(c) || []), w])
export const CHARS = [...byChar.keys()]

export const canWrite = r => (r?.ok || 0) >= 2
export function answerWriting(map = {}, c, right, now = Date.now()) {
  const p = map[c] || { ok: 0, reps: 0 }
  const early = right && p.ok > 0 && p.due > now // extra practice before it is due doesn't push it further away
  const ok = !right ? 0 : early ? p.ok : p.ok + 1
  return { ...map, [c]: { ok, reps: p.reps + 1, last: now, due: early ? p.due : now + GAP[Math.min(ok, GAP.length - 1)] * DAY } }
}

// The word that asks for the character: one the learner has studied if there is one, and two characters rather than one
// (on its own, "shì" could be a dozen characters).
export function wordFor(c, studied = {}) {
  const score = w => (studied[w.h] ? 4 : 0) + (w.h.length === 2 ? 2 : w.h.length === 3 ? 1 : 0)
  return byChar.get(c).reduce((a, b) => (score(b) > score(a) ? b : a))
}
export const blank = (h, c) => h.replaceAll(c, '＿')

// Everything in the order it should be learned: characters from words already studied (newest first), then the current
// track, then the rest.
export function writingOrder(studied = {}, track) {
  const words = [...POOL.values()].filter(w => studied[w.h]).sort((a, b) => (studied[b.h].last || 0) - (studied[a.h].last || 0))
  return [...new Set([...words, ...UNIQUE_WORDS.filter(w => w.track === track)].flatMap(w => w.h.match(/[\u3400-\u9fff]/g) || []).concat(CHARS))]
}
export const dueWriting = (map = {}, now = Date.now()) => CHARS.filter(c => map[c] && (map[c].due || 0) <= now).sort((a, b) => map[a].due - map[b].due)
export function pickWriting({ writing = {}, words = {}, track }, n = 5, now = Date.now()) {
  return [...dueWriting(writing, now), ...writingOrder(words, track).filter(c => !writing[c])].slice(0, n)
}

// A session. A new character is traced first and written from memory one step later, so it isn't just copied from the
// screen a second ago. A known one goes straight to memory.
export function writingSteps(chars, writing = {}, trace = false) {
  const isNew = c => trace || !writing[c]
  const steps = chars.filter(c => !isNew(c)).map(c => ({ c, kind: 'memory' }))
  let waiting = null
  for (const c of chars.filter(isNew)) {
    steps.push({ c, kind: 'trace' })
    if (waiting) steps.push({ c: waiting, kind: 'memory' })
    waiting = c
  }
  if (waiting) steps.push({ c: waiting, kind: 'memory' })
  return steps.map((s, i) => ({ ...s, key: `${i}${s.c}` }))
}
// From memory: a slip or two is fine, more for characters with many strokes. Being shown the answer is not.
export const wroteIt = (mistakes, strokes, helped) => !helped && mistakes <= Math.max(1, Math.floor(strokes / 4))

export function findChars(q, order) {
  const s = q.trim().toLowerCase(), flat = plain(s).replace(/\s/g, '')
  if (!s) return order
  if (/[\u3400-\u9fff]/.test(s)) return order.filter(c => s.includes(c))
  return order.filter(c => byChar.get(c).some(w => plain(w.p).toLowerCase().replace(/[\s’']/g, '').startsWith(flat) || w.e.toLowerCase().split(/[^a-z]+/).some(x => x && x.startsWith(s))))
}
export const strokesUrl = c => `/strokes/${c.codePointAt(0).toString(16)}.json`
