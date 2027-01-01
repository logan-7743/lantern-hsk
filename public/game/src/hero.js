// 安守仁 himself: what he remembers, how strong he is, what's in his pocket and his stomach. All in localStorage.
import { STATS, daysBetween, effective, grow, known, pick, rank, ready, remember, reward, seen, solid, weakest } from './logic.js'
import { read, save } from './ui.js'
import COURSE from './course.js'

export let bank = []
// Your own Lantern history if scripts/my-words.mjs has made it, otherwise the course from the beginning.
// Inside the Lantern app (same website) the app's own record of each word wins, and every answer is handed back through zp-answers.
const LANTERN = 'lantern-hsk-v2', app = read(LANTERN, null), BOX = [.5, 1, 2, 4, 8, 16, 32]
export const inApp = location.pathname.startsWith('/game/')
// The course map (scripts/course.mjs), the lessons this learner has finished, and the track they are on. Outside the app nobody knows the last two.
export const TRACKS = COURSE.tracks, completed = inApp && app ? app.completed || {} : null, appTrack = inApp && TRACKS.some(t => t.id === app?.track) ? app.track : null
// Where the gym's words come from: one track, or null for everything. It follows the learner's track in Lantern until they choose otherwise (zp-track).
export const source = () => TRACKS.find(t => t.id === read('zp-track', appTrack)) || null
export const setSource = id => { if (id === (appTrack || 'all')) try { localStorage.removeItem('zp-track') } catch { /* private window */ } else save('zp-track', id) }
async function fromApp() {
  const missed = new Set(Object.values(app.placement || {}).flatMap(p => (p.answers || []).filter(a => a.skill === 'vocab' && a.correct === false).map(a => a.prompt)))
  return (await import('./starter.js')).default.map(w => {
    const v = app.words?.[w.word]
    if (mem[w.id] && (v?.last ?? 0) >= (mem[w.id].t ?? 0)) delete mem[w.id] // Lantern already has this answer, or a newer one
    if (v && (v.right || v.wrong || v.reps)) return { ...w, s: v.s || BOX[v.box] || .2, due: v.dueAt ?? (Date.parse(v.due) || 0) }
    return missed.has(w.word) ? { ...w, s: .4, due: 0 } : w
  })
}
export const load = async () => { bank = app ? await fromApp() : await fetch('personal/words.json').then(r => r.ok ? r.json() : Promise.reject()).catch(async () => (await import('./starter.js')).default) }

const today = () => new Date().toLocaleDateString('en-CA')
export const GOAL = 15, NEW_A_DAY = 15, WAKE = 5
export const mem = read('zp-mem', {})
export const hero = { xp: { power: 0, speed: 0, stamina: 0, tech: 0 }, money: 50, food: null, last: null, streak: 0, goalDay: null, day: null, clean: 0, fresh: 0, moves: [], flags: {}, ...read('zp-hero', {}) }
export const keep = () => { save('zp-hero', hero); save('zp-mem', mem) }
function newDay() { const t = today(); if (hero.day !== t) Object.assign(hero, { day: t, clean: 0, fresh: 0 }); return t }
newDay()

export const idle = () => daysBetween(hero.last, today())
export const stat = k => effective(hero.xp[k], idle())
export const level = () => rank(hero.xp)
export const STAT = { power: ['力量', 'Power', 'hits harder'], speed: ['速度', 'Speed', 'more time to answer and block'], stamina: ['耐力', 'Stamina', 'more health'], tech: ['技术', 'Technique', 'combo meter fills faster'] }

// Counts one answer. Only a word that was due (or new) makes him stronger; the rest is a warm-up.
// A fast answer pays extra but is not better proof of memory. Returns { fresh, points, extra: { yuan, points } }, extra being the part earned by speed.
export function learn(w, kind, stats, worth = 1, fast = 0) {
  const now = Date.now(), t = newDay(), first = !seen(w, mem), fresh = ready(w, mem, now), good = kind === 'crit'
  mem[w.id] = { ...remember(w, mem, kind, now), t: now }
  // Same rule as his muscles: an early right answer proves nothing, a miss always counts.
  if (inApp && (fresh || kind === 'miss' || kind === 'slow')) save('zp-answers', [...read('zp-answers', []), { w: w.word, kind, t: now, k: [stats].flat().includes('stamina') ? 'listen' : 'produce' }])
  if (first && (good || kind === 'weak')) hero.fresh++
  let points = 0
  const extra = { yuan: 0, points: 0 }, speed = reward(good ? fast : 0)
  if (fresh && (good || kind === 'weak')) {
    points = worth * (good ? 1.5 : .5)
    for (const k of [stats].flat()) { const each = points / [stats].flat().length, plain = grow(hero.xp[k], each); hero.xp[k] = grow(hero.xp[k], each * speed.times); extra.points += hero.xp[k] - plain }
    if (good) {
      extra.yuan = speed.yuan; hero.money += 2 + extra.yuan; hero.clean++
      if (hero.clean === WAKE) hero.last = t // enough to shake off the rust
      if (hero.clean === GOAL && hero.goalDay !== t) { hero.streak = daysBetween(hero.goalDay, t) === 1 ? hero.streak + 1 : 1; hero.goalDay = t }
    }
  }
  keep()
  return { fresh, points, extra }
}
export const choose = o => pick(bank, mem, { now: Date.now(), fresh: Math.max(0, NEW_A_DAY - hero.fresh), ...o })
// The same from the chosen track. A track that can't fill the workout is topped up from everything else.
export function chooseFrom(o) {
  const t = source(), only = o.only || (() => true)
  if (!t) return choose(o)
  const own = new Set(t.units.flatMap(u => u.words)), got = choose({ ...o, only: w => own.has(w.word) && only(w) })
  return got.length < o.n ? [...got, ...choose({ ...o, n: o.n - got.length, only: w => !own.has(w.word) && only(w) })] : got
}
export const wordsOf = list => bank.filter(w => list.includes(w.word))
export const isDue = w => ready(w, mem, Date.now())
// Pay for something that isn't a word: money, and a little of one stat.
export const earn = (yuan, k, points = 0) => { hero.money += yuan; if (k) hero.xp[k] = grow(hero.xp[k], points); keep() }
export const isNew = w => !seen(w, mem)
export const dueCount = () => bank.filter(w => seen(w, mem) && ready(w, mem, Date.now())).length
export const newLeft = () => Math.min(bank.filter(isNew).length, Math.max(0, NEW_A_DAY - hero.fresh))
export const weakWords = n => weakest(bank, mem, n)
export const knownWords = () => known(bank, mem)
export const strength = w => solid(w, mem)
export { STATS }
