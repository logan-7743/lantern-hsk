// Grammar homework: three sentences of your own for a grammar point, handed in, checked by the AI teacher and kept.
//
// state.homework = { [point id]: {
//   draft: ['', '', ''], redo, du,       what is being written now; redo = these are second goes at sentences marked wrong; du = when
//   drill: { t, acc },                   the last time the drill was finished
//   tries: [{ t, redo?, c?, items }]     what was handed in, oldest first. c = when it was checked; without it nobody has checked it yet
// } }
// items: [{ zh, ok?, uses?, gram?, better?, why? }]. ok is missing until a sentence has been checked, and never guessed.
// Shared with the /api/state and /api/homework functions: keep it free of browser code and of the course data.

export const SENTENCES = 3, MAX_LEN = 80, KEEP = 12 // sentences per homework, characters per sentence, hand-ins kept per point
export const bare = s => String(s || '').replace(/[^\u3400-\u9fffA-Za-z0-9]/g, '')
// One line, without the characters that have no place in a sentence.
export const tidy = s => String(s || '').replace(/[\s\u0000-\u001f\u007f\u200b-\u200f\u2028-\u202e\u2060-\u206f\ufeff]+/g, ' ').trim()
const hasHan = s => /[\u3400-\u9fff]/.test(s)
const blank = () => Array(SENTENCES).fill('')

export const draftOf = rec => Array.from({ length: SENTENCES }, (_, i) => rec?.draft?.[i] || '')
export const lastTry = rec => rec?.tries?.at(-1)
const passed = t => t.items.every(x => x.ok)
const checkedLast = rec => [...(rec?.tries || [])].reverse().find(t => t.c)

export const STATUS = { new: 'Not started', doing: 'In progress', redo: 'Needs another go', done: 'Homework done' }
export function statusOf(rec) {
  const last = checkedLast(rec)
  if (last && passed(last)) return 'done'
  if (lastTry(rec) && !lastTry(rec).c) return 'doing' // handed in, waiting to be checked
  if (last) return 'redo'
  return rec?.drill || draftOf(rec).some(s => s.trim()) ? 'doing' : 'new'
}

// What stops these sentences from being handed in, as a message for the learner, or null. before: the hand-in being redone.
export function problemWith(list, examples = [], before = null) {
  const said = examples.map(bare), seen = new Set()
  for (const [i, raw] of list.entries()) {
    const s = tidy(raw), b = bare(s), n = `Sentence ${i + 1}`
    if (!s) return `${n} is still empty.`
    if (!hasHan(s)) return `${n} has no Chinese characters. Pinyin can’t be checked here.`
    if ([...s].length > MAX_LEN) return `${n} is too long. Keep it under ${MAX_LEN} characters.`
    if (seen.has(b)) return `${n} is the same as one you already wrote.`
    if (said.includes(b)) return `${n} is one of the examples. Write one of your own.`
    if (before?.items[i] && !before.items[i].ok && bare(before.items[i].zh) === b) return `${n} hasn’t changed yet.`
    seen.add(b)
  }
  return null
}

// Every function below takes the point's record and returns the next one.
export const write = (rec, i, text, now = Date.now()) => ({ ...rec, draft: draftOf(rec).map((s, k) => (k === i ? text : s)), du: now })
export const drilled = (rec, acc, now = Date.now()) => ({ ...rec, drill: { t: now, acc } })
export const redoOf = (rec, now = Date.now()) => ({ ...rec, draft: lastTry(rec).items.map(x => x.zh), redo: true, du: now })
export const startAgain = (rec, now = Date.now()) => ({ ...rec, draft: blank(), redo: false, du: now })

// The hand-in for this draft. In a redo, a sentence that was already right keeps its mark and is not checked again.
export function handInOf(rec, now = Date.now()) {
  const before = rec?.redo ? lastTry(rec) : null
  const items = draftOf(rec).map((s, i) => {
    const old = before?.items[i], zh = tidy(s)
    return old?.ok && bare(old.zh) === bare(zh) ? old : { zh }
  })
  return { t: now, ...(before ? { redo: true } : {}), ...(items.every(x => x.ok) ? { c: now } : {}), items }
}
export const handIn = (rec, t, now = Date.now()) => ({ ...rec, draft: blank(), redo: false, du: now, tries: [...(rec?.tries || []), t].slice(-KEEP) })

export const waiting = t => t.items.filter(x => x.ok === undefined)
// results: one per waiting sentence, in order. A hand-in that is gone or already checked is left alone.
export function marked(rec, t, results, now = Date.now()) {
  return { ...rec, tries: (rec?.tries || []).map(x => {
    if (x.t !== t || x.c) return x
    let n = 0
    return { ...x, c: now, items: x.items.map(i => (i.ok === undefined ? { ...i, ...results[n++] } : i)) }
  }) }
}

// Two devices: every hand-in is kept, a checked copy beats an unchecked one, and the newest draft and drill win.
export function mergeHomework(a = {}, b = {}) {
  const out = { ...a }
  for (const [id, y] of Object.entries(b || {})) {
    const x = Object.hasOwn(out, id) ? out[id] : null
    if (!x) { out[id] = y; continue }
    const tries = new Map((x.tries || []).map(t => [t.t, t]))
    for (const t of y.tries || []) if (!tries.has(t.t) || (t.c && !tries.get(t.t).c)) tries.set(t.t, t)
    const d = (y.du || 0) > (x.du || 0) ? y : x
    const drill = (y.drill?.t || 0) > (x.drill?.t || 0) ? y.drill : x.drill
    out[id] = { ...(d.draft ? { draft: d.draft, redo: d.redo, du: d.du } : {}), ...(drill ? { drill } : {}), tries: [...tries.values()].sort((m, n) => m.t - n.t).slice(-KEEP) }
  }
  return out
}

const dayOf = t => new Date(t).toLocaleDateString('en-CA')
// The point to suggest today, and why: first what needs another go, then what was started, then a new one, from the chosen track first.
export function suggest(points, homework = {}, { track, completed = {}, now = Date.now() } = {}) {
  const rec = g => homework[g.id], st = g => statusOf(rec(g))
  const newest = r => Math.max(r?.du || 0, r?.drill?.t || 0, lastTry(r)?.t || 0)
  const doneToday = points.some(g => (rec(g)?.tries || []).some(t => t.c && dayOf(t.t) === dayOf(now) && passed(t)))
  const pick = (list, why) => list[0] && { point: list[0], why, doneToday }
  const of = s => points.filter(g => st(g) === s)
  const fresh = of('new'), mine = fresh.filter(g => g.track === track)
  return pick(of('redo').sort((a, b) => newest(rec(a)) - newest(rec(b))), 'Some sentences need another go.')
    || pick(of('doing').sort((a, b) => newest(rec(b)) - newest(rec(a))), 'You already started this one.')
    || pick(mine.filter(g => completed[`${g.id}-1`]), 'You met this in a lesson.')
    || pick(mine, 'Next in your track.')
    || pick(fresh, 'A new one.')
    || pick([...points].sort((a, b) => newest(rec(a)) - newest(rec(b))), 'You have done them all. This one was the longest ago.')
}
