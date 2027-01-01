import { applyAttempt } from './analytics'
import { review, migrate, gradeFrom, isDue, retrievability } from './fsrs'

// All progress lives in localStorage. Spaced repetition is FSRS (see lib/fsrs.js) for every word and custom card.
const KEY = 'lantern-hsk-v2'
export const STORE_KEY = KEY

export const defaultState = {
  xp: 0, streak: 0, lastDay: null, goal: 30,
  dailyXp: {},      // { '2026-12-20': 40 }
  completed: {},    // { 'u1-1': { best: 0.9, times: 2, modes: { vocab: true } } }
  stories: {},      // { 's-food-1': { best: 1, times: 1 } }
  stations: {},     // the other steps of a unit: { 'travel-3a:chat': { t, best, times } } (see lib/stations.js)
  words: {},        // { '打扫': { s, d, last, dueAt, due, reps, lapses, box, right, wrong, hist } }
  decks: [],        // custom flashcard decks: [{ id, name, cards: [{ id, front, back, note? }], created }]
  cards: {},        // scheduling for custom cards: { '<deckId>:<cardId>': { s, d, last, dueAt, ... } }
  maps: {},         // word map tests: { '理': { n: 9, of: 18, times: 2 } }
  radicals: {},     // radicals quiz: { '氵': { ok: right answers in a row, reps, last } }
  writing: {},      // handwriting: { '理': { ok: times in a row from memory, reps, last, due } }
  homework: {},     // grammar homework: { 'food-3b': { draft, drill, tries } } (see lib/homework.js)
  placement: {},
  answers: { since: 0, log: [], sum: {} }, // every graded answer, right or wrong (see lib/answers.js)
  sessions: [],     // [{ t, kind, track, mode, n, acc, dur }] for analytics    // { food: { study, label, score, note, byLevel, bySkill, answers, date } }
  showPinyin: true,
  track: 'everyday',
  mode: 'mixed',
  settings: { rate: 1, sound: true, theme: 'system', autoplay: true, newPerDay: 15 },
}

export const today = () => new Date().toLocaleDateString('en-CA')
export function addDays(day, n) {
  const d = new Date(day + 'T00:00:00')
  d.setDate(d.getDate() + n)
  return d.toLocaleDateString('en-CA')
}

export function load() {
  try {
    const saved = JSON.parse(localStorage.getItem(KEY)) || {}
    return { ...defaultState, ...saved, settings: { ...defaultState.settings, ...saved.settings } }
  }
  catch { return { ...defaultState } }
}
export const save = s => localStorage.setItem(KEY, JSON.stringify(s))

// Every graded answer anywhere in the app. meta.grade (1–4) comes from flashcards; otherwise it is
// derived from right/wrong and response time. meta.at: when it was answered, if that was earlier.
export function recordAnswer(s, id, correct, meta = {}) {
  const g = meta.grade ?? gradeFrom(correct, meta)
  const prev = migrate(s.words[id])
  let w = applyAttempt({ right: 0, wrong: 0, ...prev }, { ok: g > 1, ...meta }, meta.at)
  w = { ...w, ...review(prev, g, meta.at), right: w.right + (g > 1 ? 1 : 0), wrong: w.wrong + (g > 1 ? 0 : 1) }
  return { ...s, words: { ...s.words, [id]: w } }
}

// The learner's own verdict on a word or sentence: 'easy' | 'ok' | 'hard' (null clears it). Lessons and Smart
// review read these (see lib/exercises.js), and the Insights report lists them so content can be re-levelled.
export function rateItem(s, item, r, meta = {}, now = Date.now()) {
  return { ...s, ratings: { ...s.ratings, [item]: { r, t: now, ...meta } } }
}

// "+ Review" from smart subtitles: schedule a course word as a new card, due now, without grading it.
// A word that already has a schedule is left alone.
export function addToReview(s, id, now = Date.now()) {
  if (s.words[id]) return s
  return { ...s, words: { ...s.words, [id]: { dueAt: now, due: today(), reps: 0, lapses: 0, right: 0, wrong: 0, added: now } } }
}
// Words outside the course (looked up anywhere in the app, or tapped in subtitles) go to a custom deck, "Saved words",
// created on first use. It began as "From videos", hence the ids. card: { id, front, back, note? }
export const VIDEO_DECK = 'from-videos'
export const videoDeckId = s => ((s.deletedDecks || []).includes(VIDEO_DECK) ? (s.decks || []).find(d => d.fromVideos)?.id : VIDEO_DECK)
export function addToVideoDeck(s, card, now = Date.now()) {
  const decks = s.decks || []
  // The deck id is fixed unless the learner deleted that deck before (deletions sync), then a fresh one is made.
  const id = videoDeckId(s) || `${VIDEO_DECK}-${now.toString(36)}`
  const deck = decks.find(d => d.id === id)
  if (deck?.cards.some(c => c.id === card.id)) return s
  const next = deck
    ? { ...deck, name: deck.name === 'From videos' ? 'Saved words' : deck.name, emoji: deck.name === 'From videos' ? '🔖' : deck.emoji, cards: [...deck.cards, card], u: now }
    : { id, name: 'Saved words', emoji: '🔖', color: '#e04f3c', fromVideos: true, cards: [card], created: now, u: now }
  return { ...s, decks: [...decks.filter(d => d.id !== id), next] }
}
export const inVideoDeck = (s, cardId) => {
  const id = videoDeckId(s)
  return !!(s.decks || []).find(d => d.id === id)?.cards.some(c => c.id === cardId)
}

// A rating on a custom-deck card.
export function gradeCard(s, key, g) {
  const prev = s.cards?.[key]
  return { ...s, cards: { ...s.cards, [key]: { ...review(prev, g), right: (prev?.right || 0) + (g > 1 ? 1 : 0), wrong: (prev?.wrong || 0) + (g > 1 ? 0 : 1) } } }
}

// target: { lessonId?, storyId?, testOut?: [lessonIds], passed?, mode, kind?, track? }; info: { n, dur }
export function finishSession(s, target, xp, accuracy, info = {}) {
  const t = today()
  const streak = s.lastDay === t ? s.streak : s.lastDay === addDays(t, -1) ? s.streak + 1 : 1
  const bump = (prev, extra = {}) => ({
    best: Math.max(prev?.best ?? 0, accuracy), times: (prev?.times ?? 0) + 1, ...extra,
  })
  let { completed, stories } = s
  if (target.lessonId) {
    const prev = completed[target.lessonId]
    completed = { ...completed, [target.lessonId]: bump(prev, { modes: { ...prev?.modes, [target.mode]: true } }) }
  }
  if (target.testOut && target.passed) {
    completed = { ...completed }
    for (const id of target.testOut) completed[id] ||= { best: accuracy, times: 1, modes: {}, testedOut: true }
  }
  if (target.storyId) stories = { ...stories, [target.storyId]: bump(stories[target.storyId]) }
  return {
    ...s, xp: s.xp + xp, streak, lastDay: t, completed, stories,
    sessions: [...(s.sessions || []), { t: Date.now(), kind: target.kind || (target.lessonId ? 'lesson' : target.storyId ? 'story' : target.testOut ? 'test-out' : 'review'), track: target.track, mode: target.mode, n: info.n ?? 0, acc: accuracy, dur: info.dur ?? 0, xp }].slice(-300),
    dailyXp: { ...s.dailyXp, [t]: (s.dailyXp[t] ?? 0) + xp },
  }
}

// XP for anything else that builds your Chinese: watching, listening, logged study outside the app.
// entry: { kind: 'watch' | 'log' | 'placement' | ..., label, dur?, track?, ref? }
export const XP_PER_MIN = 2
export function addActivity(s, xp, entry = {}) {
  if (!(xp > 0)) return s
  const t = today()
  const streak = s.lastDay === t ? s.streak : s.lastDay === addDays(t, -1) ? s.streak + 1 : 1
  return {
    ...s, xp: s.xp + xp, streak, lastDay: t,
    dailyXp: { ...s.dailyXp, [t]: (s.dailyXp[t] ?? 0) + xp },
    sessions: mergeOrPush(s.sessions || [], { t: Date.now(), acc: null, n: 0, dur: 0, ...entry, xp }),
  }
}
// Entries sharing a `key` (e.g. one clip being watched, saved every half minute) collapse into one.
function mergeOrPush(list, e) {
  const last = list[list.length - 1]
  if (e.key && last?.key === e.key) return [...list.slice(0, -1), { ...last, ...e, xp: last.xp + e.xp }]
  return [...list, e].slice(-300)
}

// Words due for review (optionally limited to a set of ids), most-forgotten first.
export function dueWords(s, onlyIds, now = Date.now()) {
  const r = w => (w.s ? retrievability(Math.max(0, (now - w.last) / 864e5), w.s) : 0)
  return Object.entries(s.words)
    .filter(([id, w]) => isDue(w, now) && (!onlyIds || onlyIds.has(id)))
    .sort((a, b) => r(a[1]) - r(b[1]))
    .map(([id]) => id)
}
// Words first studied today (for the daily new-card limit).
export const newToday = s => Object.values(s.words).filter(w => w.hist?.[0] && new Date(w.hist[0].t).toLocaleDateString('en-CA') === today()).length

// Days studied: any day with XP counts. A streak resets; this only grows.
export function studyStats(s) {
  const days = Object.entries(s.dailyXp || {}).filter(([, xp]) => xp > 0).map(([d]) => d).sort()
  const t = today(), month = t.slice(0, 7)
  let best = 0, run = 0, prev = null
  for (const d of days) { run = prev && addDays(prev, 1) === d ? run + 1 : 1; best = Math.max(best, run); prev = d }
  const last30 = days.filter(d => d > addDays(t, -30)).length
  return { total: days.length, thisMonth: days.filter(d => d.startsWith(month)).length, dayOfMonth: +t.slice(8), last30, best, set: new Set(days) }
}

export function liveStreak(s) {
  const t = today()
  return s.lastDay === t || s.lastDay === addDays(t, -1) ? s.streak : 0
}

export const resetProgress = s => ({ ...defaultState, answers: { since: Date.now(), log: [], sum: {} }, settings: s.settings, track: s.track, mode: s.mode, placement: s.placement, decks: s.decks || [], welcome: s.welcome || { pick: 'reset', t: Date.now() } })
