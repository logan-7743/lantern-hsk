// The word map: every everyday word built from one character. The words come from data/families.js plus the course.
import FAMILIES from '../data/families'
import { UNIQUE_WORDS } from '../data/index'

const POOL = new Map() // word -> { h, p, e, course? }
for (const [, , ws] of FAMILIES) for (const [h, p, e] of ws) if (!POOL.has(h)) POOL.set(h, { h, p, e })
for (const w of UNIQUE_WORDS) if (w.h.length > 1 && w.h.length < 5) POOL.set(w.h, { h: w.h, p: w.p, e: w.e, course: true })

const MIN = 6, MAX = 18 // fewer than 6 is not a map; more than 18 does not fit on a phone
const MEANING = Object.fromEntries(FAMILIES.map(([c, m]) => [c, m]))
const LISTED = Object.fromEntries(FAMILIES.map(([c, , ws]) => [c, ws.map(w => w[0])]))

const byChar = new Map()
for (const w of POOL.values()) for (const c of new Set(w.h)) byChar.set(c, [...(byChar.get(c) || []), w])

// The words on one character's map. Hand-picked ones first, then the rest of the pool, course words before others.
export function wordsOf(c) {
  const listed = (LISTED[c] || []).map(h => POOL.get(h))
  const rest = (byChar.get(c) || []).filter(w => !listed.includes(w)).sort((a, b) => !!b.course - !!a.course)
  return [...listed, ...rest].slice(0, MAX)
}
export const hasMap = c => (byChar.get(c)?.length || 0) >= MIN
export const meaningOf = c => MEANING[c] || null
// Hand-picked characters first, then the others by how many words they make.
export const MAPS = [
  ...FAMILIES.map(f => f[0]),
  ...[...byChar].filter(([c, ws]) => !MEANING[c] && ws.length >= MIN && /[\u4e00-\u9fff]/.test(c)).sort((a, b) => b[1].length - a[1].length).map(([c]) => c),
]

// Left and right columns: words that end with the character on the left (管理), words that start with it on the right (理由),
// then moved across until both sides are the same height.
export function sides(c, words) {
  const left = words.filter(w => w.h.endsWith(c)), right = words.filter(w => !w.h.endsWith(c))
  while (left.length - right.length > 1) right.push(left.pop())
  while (right.length - left.length > 1) left.push(right.pop())
  return [left, right]
}

// A typed answer in the "name them" test: 'new' | 'again' | 'bonus' (a real word that is not on the map) | 'missing' (no such character in it) | 'unknown'
export function judge(c, typed, found, isWord) {
  const w = typed.replace(/[^\u3400-\u9fff]/g, '')
  if (!w) return { w, r: 'empty' }
  if (!w.includes(c)) return { w, r: 'missing' }
  if (found.includes(w)) return { w, r: 'again' }
  if (wordsOf(c).some(x => x.h === w)) return { w, r: 'new' }
  return { w, r: w.length > 1 && (POOL.has(w) || isWord(w)) ? 'bonus' : 'unknown' }
}
