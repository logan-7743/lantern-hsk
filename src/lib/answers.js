// One record of every graded answer in the app, whatever screen it came from. The word schedule (store.js) says when to
// review a word; this says what went wrong: what was asked, what was answered instead, where, and in which skill.
//
// state.answers = {
//   since,  when the record was last cleared (Reset progress)
//   log     the newest LOG answers in full (see entryOf for the keys)
//   sum     running totals that outlive the log, kept apart for each device: { [device]: { q: items, b: buckets } }
//             items:   { '<source>|<what was asked>': [right, wrong, don't know, last time, { answered instead: times }, right answer?] }
//             buckets: { '<source>|<skill>|<HSK level or 0>': [right, wrong, don't know] }
// }
// Each device only ever adds to its own totals, so merging two copies takes the larger number and nothing is counted twice.
// This file is shared with the /api/state function: keep it free of browser code and of the course data.

export const LOG = 1200, ITEMS = 1500, INSTEAD = 6 // caps: answers in full, items per device, different wrong answers per item

export const SOURCES = {
  lesson: 'Lessons', smart: 'Smart review', test: 'Test out', dictation: 'Dictation', grammar: 'Grammar drills', homework: 'Grammar homework', cards: 'Word flash cards', deck: 'My decks',
  story: 'Stories', theater: 'Theater', tdict: 'Theater dictation', clip: 'What did they say?', chat: 'Texting', place: 'Placement tests', map: 'Word map', radical: 'Radicals', hand: 'Handwriting', game: 'Game',
}
export const SKILLS = {
  recog: 'Recognition', listen: 'Listening', produce: 'Recall & writing', speak: 'Speaking', read: 'Reading', grammar: 'Grammar',
  recall: 'Naming words', radical: 'Radicals', hand: 'Handwriting', text: 'Texting',
}
export const RIGHT = 1, WRONG = 0, DUNNO = 2, LOOKUP = 3

const cut = (s, n) => { const c = [...String(s).trim()]; return c.length > n ? c.slice(0, n - 1).join('') + '…' : c.join('') }
let seq = 0

// a: { s: source, k: skill, q: what was asked, o: outcome, and when they apply:
//      c: what was answered instead, a: the right answer (when q is not it), v: kind of question, ms, l: HSK level,
//      w: course words involved (a leading '-' marks one known to be missed), n: true = not a first try,
//      u: true = could not be checked properly, g: flash card rating 1–4, p: [right, asked] when one answer has several parts }
export function entryOf(a, dev, t = Date.now()) {
  const e = { i: `${dev}-${t.toString(36)}${(seq++ % 1296).toString(36).padStart(2, '0')}`, t, s: a.s, k: a.k, q: cut(a.q, 60), o: a.o }
  if (a.c && a.o === WRONG) e.c = cut(a.c, 60)
  if (a.a && a.o !== RIGHT) e.a = cut(a.a, 80)
  if (a.v) e.v = a.v
  if (a.ms != null) e.ms = Math.round(Math.min(a.ms, 120000))
  if (a.l) e.l = a.l
  if (a.w?.length && !(a.w.length === 1 && a.w[0] === a.q)) e.w = a.w.slice(0, 18)
  if (a.n) e.n = 1
  if (a.u) e.u = 1
  if (a.g) e.g = a.g
  if (a.p) e.p = a.p
  return e
}

const own = (o, k) => (Object.hasOwn(o, k) ? o[k] : undefined)
// Only first tries that could be checked are counted. A look-up is a signal, not an answer.
const counts = e => !e.n && !e.u && e.o !== LOOKUP
function count(sum = { q: {}, b: {} }, e) {
  if (!counts(e)) return sum
  const q = { ...sum.q }, b = { ...sum.b }
  const item = (name, o, c, a) => {
    const key = `${e.s}|${name}`, x = own(q, key) || [0, 0, 0, 0, {}], n = [...x]
    n[o === RIGHT ? 0 : o === WRONG ? 1 : 2]++
    n[3] = Math.max(n[3], e.t)
    n[4] = c ? trim({ ...x[4], [c]: (own(x[4], c) || 0) + 1 }) : x[4]
    if (a) n[5] = a
    q[key] = n
  }
  if (e.k !== 'recall') item(e.q, e.o, e.c, e.a)
  // The words inside a dictated line, or on a word map: each one heard or missed. They are not extra answers, so not in the buckets.
  if (e.k === 'recall' || e.k === 'listen') for (const w of e.w || []) {
    const miss = w[0] === '-', h = miss ? w.slice(1) : w
    // Picking the right line out of four doesn't prove that each word in it was heard.
    if (h !== e.q && (miss || (e.o === RIGHT && e.v !== 'pick') || e.p)) item(h, miss ? DUNNO : RIGHT)
  }
  // Texting only ever reports corrections, so it has no accuracy.
  if (e.s !== 'chat') {
    const key = `${e.s}|${e.k}|${e.l || 0}`, n = [...(own(b, key) || [0, 0, 0])]
    if (e.k === 'recall') { n[0] += e.p[0]; n[2] += e.p[1] - e.p[0] } // a word map: every word asked for is one
    else n[e.o === RIGHT ? 0 : e.o === WRONG ? 1 : 2]++
    b[key] = n
  }
  return { q: capItems(q), b }
}
const byKey = (a, b) => (a[0] < b[0] ? -1 : a[0] > b[0] ? 1 : 0)
const trim = c => { const l = Object.entries(c); return l.length <= INSTEAD ? c : Object.fromEntries(l.sort((a, b) => b[1] - a[1] || byKey(a, b)).slice(0, INSTEAD)) }
// Over the cap, items never missed go first, then the ones not seen for longest.
function capItems(q) {
  const l = Object.entries(q)
  if (l.length <= ITEMS) return q
  const missed = x => (x[1] + x[2] > 0 ? 1 : 0)
  return Object.fromEntries(l.sort((a, b) => missed(b[1]) - missed(a[1]) || b[1][3] - a[1][3] || byKey(a, b)).slice(0, ITEMS))
}
const sorted = log => log.sort((a, b) => a.t - b.t || (a.i < b.i ? -1 : 1)).slice(-LOG)
const devOf = e => e.i.slice(0, e.i.indexOf('-'))

export function addAnswer(s, e) {
  const A = s.answers || {}
  const dev = devOf(e)
  return { ...s, answers: { since: A.since || 0, log: [...(A.log || []), e].slice(-LOG), sum: { ...A.sum, [dev]: count(A.sum?.[dev], e) } } }
}

const maxOf = (a = [], b = []) => [0, 1, 2].map(k => Math.max(a[k] || 0, b[k] || 0))
const union = (a = {}, b = {}, pick) => { const out = { ...a }; for (const k of Object.keys(b)) out[k] = own(out, k) === undefined ? b[k] : pick(out[k], b[k]); return out }
const mergeSum = (a, b) => union(a, b, (x, y) => ({
  q: capItems(union(x.q, y.q, (m, n) => {
    const last = n[3] >= m[3] ? n : m, a = last[5] || m[5] || n[5]
    return [...maxOf(m, n), last[3], trim(union(m[4], n[4], Math.max)), ...(a ? [a] : [])]
  })),
  b: union(x.b, y.b, maxOf),
}))
export function mergeAnswers(a, b) {
  if (!a || !b) return a || b
  // One side was reset after the other last heard about it: keep only what the other did after the reset.
  const since = Math.max(a.since || 0, b.since || 0)
  const [x, y] = [a, b].map(v => {
    if ((v.since || 0) === since) return v
    const log = (v.log || []).filter(e => e.t > since), sum = {}
    for (const e of log) sum[devOf(e)] = count(sum[devOf(e)], e)
    return { log, sum }
  })
  const log = new Map([...(x.log || []), ...(y.log || [])].map(e => [e.i, e]))
  return { since, log: sorted([...log.values()]), sum: mergeSum(x.sum, y.sum) }
}

// ---------- reading it ----------
export const ENOUGH = 10 // answers needed before a percentage is shown
// Everything Insights shows, for one source or all of them.
export function mistakes(answers, source = 'all') {
  const skills = {}, levels = {}, items = Object.create(null), used = {}, parts = [0, 0, 0]
  const add = (o, k, v) => { const n = (o[k] ||= [0, 0, 0]); v.forEach((x, i) => { n[i] += x }) }
  for (const { q, b } of Object.values(answers?.sum || {})) {
    for (const [key, v] of Object.entries(b)) {
      const [s, k, l] = key.split('|')
      add(used, s, v)
      if (source !== 'all' && s !== source) continue
      add(skills, k, v); v.forEach((x, i) => { parts[i] += x })
      if (l !== '0') add(levels, l, v)
    }
    for (const [key, v] of Object.entries(q)) {
      const s = key.slice(0, key.indexOf('|')), name = key.slice(s.length + 1)
      if (s === 'chat') add(used, s, v.slice(0, 3))
      if (source !== 'all' && s !== source) continue
      const m = (items[name] ||= { q: name, right: 0, wrong: 0, dunno: 0, last: 0, instead: {}, from: [] })
      m.right += v[0]; m.wrong += v[1]; m.dunno += v[2]
      if (v[3] >= m.last) { m.last = v[3]; if (v[5]) m.a = v[5] }
      m.a ||= v[5]
      for (const [c, n] of Object.entries(v[4] || {})) m.instead[c] = (own(m.instead, c) || 0) + n
      if (!m.from.includes(s)) m.from.push(s)
    }
  }
  const missed = Object.values(items).filter(m => m.wrong + m.dunno > 0)
    .map(m => ({ ...m, missed: m.wrong + m.dunno, tries: m.right + m.wrong + m.dunno, instead: Object.entries(m.instead).sort((a, b) => b[1] - a[1]) }))
    .sort((a, b) => b.missed - a.missed || b.missed / b.tries - a.missed / a.tries || b.last - a.last)
  const looked = {}
  for (const e of answers?.log || []) if (e.o === LOOKUP) looked[e.q] = (own(looked, e.q) || 0) + 1
  return {
    n: parts[0] + parts[1] + parts[2], right: parts[0], skills, levels, missed,
    sources: Object.keys(SOURCES).filter(s => used[s]),
    looked: Object.entries(looked).filter(x => x[1] > 1).sort((a, b) => b[1] - a[1]),
  }
}
export const total = v => v[0] + v[1] + v[2]
export const percent = v => (total(v) >= ENOUGH ? Math.round((v[0] / total(v)) * 100) : null)

// ---------- one place to report to ----------
// Any screen calls answered({ … }); App.jsx listens and saves it.
let sink = null
export const onAnswered = fn => { sink = fn; return () => { if (sink === fn) sink = null } }
export const answered = a => sink?.(a)
