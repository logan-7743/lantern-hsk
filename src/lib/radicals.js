// Radical quiz questions and progress. The radicals themselves are in data/radicals.js.
import RADICALS from '../data/radicals'
import { shuffle } from './util'

export const isKnown = r => (r?.ok || 0) >= 2 // right twice in a row
export function answerRadical(map = {}, id, right, now = Date.now()) {
  const p = map[id] || { ok: 0, reps: 0 }
  return { ...map, [id]: { ok: right ? p.ok + 1 : 0, reps: p.reps + 1, last: now } }
}

// Two radicals must not be offered together when one could pass for the other: 氵/水-type pairs, both 阝, 口 and 囗.
const look = { 囗: '口' }
// Nor when both would be a fair answer: 走 and 辶 are both about walking. Each line is a group that must not be mixed.
const ALIKE = ['辶走足', '禾米饣', '艹竹', '艹禾', '艹木', '月尸', '亻女', '氵冫', '氵雨', '宀穴', '宀尸', '犭虫鸟', '讠口', '贝钅', '土石阝'].map(g => [...g])
export const alike = (a, b) => a.id !== b.id && ALIKE.some(g => g.includes(a.r) && g.includes(b.r))
// Dictionaries file these under different parts, so the other part is not offered as a wrong answer.
const DISPUTED = { 问: '口', 闷: '心' }
const clash = (a, b) => a.full === b.full || a.r === b.r || (look[a.r] || a.r) === (look[b.r] || b.r) || alike(a, b)
function others(r, n, not) {
  const out = []
  for (const x of shuffle(RADICALS)) if (x.r !== not && ![r, ...out].some(y => clash(x, y))) { out.push(x); if (out.length === n) break }
  return out
}

// n questions, radicals not known yet first. Three kinds: shape → meaning, meaning → shape, character → its radical.
export function buildRadicalQuiz(known = {}, n = 10, only = RADICALS) {
  const order = shuffle(only).sort((a, b) => isKnown(known[a.id]) - isKnown(known[b.id]))
  return order.slice(0, n).map((r, i) => {
    const kind = ['meaning', 'shape', 'char'][i % 3]
    const ex = shuffle(r.ex)[0]
    const opts = shuffle([r, ...others(r, 3, kind === 'char' ? DISPUTED[ex[0]] : null)])
    return { key: `${r.id}-${i}`, kind, r, ex, answer: opts.indexOf(r), options: opts.map(o => (kind === 'meaning' ? { en: o.en } : { zh: o.r, id: o.id, en: o.en })) }
  })
}
