// The steps of a unit on the Learn path beyond its three lessons: a drill of its grammar point, a story, a chapter of a book, a texting situation, a scene of the series,
// its characters and a round in the game, each built around the unit's own words. They open once Learn II is done and
// never block the next lesson. Finished ones are kept in state.stations[step.id] = { t, best, times }.
import { GRAMMAR, STORIES, UNITS, UNIQUE_WORDS, WORD_BY_ID } from '../data/index'
import { shuffle } from './util'
import UNIT_CHATS from '../data/unit-chats'
import SCENES from '../data/scenes'
import { BOOKS } from '../data/books/index'
import { hasMap } from './wordmap'

const han = s => s.match(/[\u3400-\u9fff]/g) || []

// Each story goes to the unit of its track whose words it uses most, one story a unit: best matches first.
export function matchStories(stories = STORIES, units = UNITS) {
  const pairs = stories.flatMap(s => {
    const text = s.items.map(i => i.zh || '').join('')
    return units.filter(u => u.track === s.track).map(u => ({ s, u, n: u.words.filter(([h]) => text.includes(h)).length + (u.level === s.level ? 0.5 : 0) }))
  }).sort((a, b) => b.n - a.n)
  const out = {}, placed = new Set()
  for (const { s, u } of pairs) if (!placed.has(s.id) && !out[u.id]) { out[u.id] = s; placed.add(s.id) }
  return out
}
const STORY_OF = matchStories()

// A book is read along its track: one chapter a unit, ending on the track's last unit (six chapters of eight units start at the third).
export function matchChapters(books = BOOKS, units = UNITS) {
  const out = {}
  for (const b of books) {
    const us = units.filter(u => u.track === b.track), from = Math.max(0, us.length - b.chapters.length)
    b.chapters.forEach((c, i) => { if (us[from + i]) out[us[from + i].id] = c })
  }
  return out
}
const CHAPTER_OF = matchChapters()

// The unit's characters worth a closer look: the ones that make many words first, four at most.
export function charsOf(unit, n = 4) {
  const all = [...new Set(unit.words.flatMap(([h]) => han(h)))]
  return [...all.filter(hasMap), ...all.filter(c => !hasMap(c))].slice(0, n)
}

export const KINDS = {
  grammar: { zh: '语', label: 'Grammar' }, story: { zh: '书', label: 'Story' }, book: { zh: '卷', label: 'Book' }, chat: { zh: '聊', label: 'Text' }, watch: { zh: '影', label: 'Watch' },
  chars: { zh: '字', label: 'Characters' }, game: { zh: '拳', label: 'Train' },
}

export function stepsFor(unit) {
  const out = [], add = (kind, key, rest) => out.push({ id: `${unit.id}:${key}`, kind, unit: unit.id, ...rest })
  const story = STORY_OF[unit.id], chat = UNIT_CHATS[unit.id]
  // The unit's grammar point, drilled: its guide, sentences that use the pattern, then its examples as dictation.
  const point = GRAMMAR.find(g => g.id === unit.id)
  if (point) add('grammar', 'grammar', { title: point.title, sub: point.anchors.join(' … ') || 'Drill the pattern', point })
  if (story) add('story', 'story', { title: story.title, sub: story.zh, story })
  const chapter = CHAPTER_OF[unit.id]
  if (chapter) add('book', 'book', { title: `${chapter.bookZh} ${chapter.n}: ${chapter.title}`, sub: chapter.zh, chapter })
  if (chat) add('chat', 'chat', { title: chat.title, sub: chat.words.join(' '), chat: { ...chat, id: `unit-${unit.id}`, track: unit.track, level: unit.level } })
  for (const scene of SCENES.filter(s => s.unit === unit.id)) add('watch', `watch:${scene.id}`, { title: scene.title, sub: scene.zh, scene })
  const chars = charsOf(unit)
  add('chars', 'chars', { title: chars.join(' '), sub: 'Parts, word families, writing', chars })
  add('game', 'game', { title: 'Heavy bag', sub: 'These words in the game', words: unit.words.map(w => w[0]) })
  return out
}
export const stepsOpen = (state, unit) => !!state.completed[`${unit.id}-2`]
export function finishStep(state, id, score = 1, now = Date.now()) {
  const p = state.stations?.[id]
  return { ...state, stations: { ...state.stations, [id]: { t: now, best: Math.max(p?.best ?? 0, score), times: (p?.times ?? 0) + 1 } } }
}

// What the game is told when a unit sends you to train (public/game reads it), and what it leaves behind when the round is over.
export const FOCUS_KEY = 'zp-focus', DONE_KEY = 'zp-done'
export function sendToGame(step, unit) {
  localStorage.setItem(FOCUS_KEY, JSON.stringify({ id: step.id, unit: unit.id, title: unit.title, track: unit.track, words: step.words, t: Date.now() }))
  location.href = '/game/index.html#train'
}
export function takeGameRounds() {
  try { const got = JSON.parse(localStorage.getItem(DONE_KEY)); localStorage.removeItem(DONE_KEY); return Array.isArray(got) ? got.filter(r => typeof r?.id === 'string') : [] } catch { return [] }
}

// "How do you say …?" for up to three of the scene's course words, with words of the same level as the wrong answers.
export function warmUps(scene, n = 3, mix = shuffle) {
  return mix((scene.words || []).map(h => WORD_BY_ID[h]).filter(Boolean)).slice(0, n).map(w => {
    const others = mix(UNIQUE_WORDS.filter(o => o.h !== w.h && o.e !== w.e && o.level === w.level && !scene.words.includes(o.h))).slice(0, 3)
    const options = mix([w, ...others])
    return { q: `How do you say “${w.e.split(';')[0]}”?`, options: options.map(o => o.h), answer: options.indexOf(w), word: w.h }
  })
}
