// Assembles all tracks (src/data/tracks/*.js, see docs/CONTENT_SPEC.md) into the app's data model.
import everyday from './tracks/everyday'
import food from './tracks/food'
import travel from './tracks/travel'
import business from './tracks/business'
import social from './tracks/social'
import culture from './tracks/culture'
import school from './tracks/school'
import { EXTRA } from './grammar'
import { BOOK_SPEAKERS } from './books/index'

const RAW = [everyday, food, travel, business, social, culture, school]
const COLORS = {
  everyday: '#e8833a', food: '#e04f3c', travel: '#2d8fd5',
  business: '#5b5bd6', social: '#d6468a', culture: '#16a085',
  school: '#6b9e23',
}

export const TRACKS = RAW.map(t => ({ id: t.id, zh: t.zh, title: t.title, blurb: t.blurb, color: COLORS[t.id] || '#c8442c' }))
export const TRACK_BY_ID = Object.fromEntries(TRACKS.map(t => [t.id, t]))
export const SPEAKERS = Object.assign({}, BOOK_SPEAKERS, ...RAW.map(t => t.speakers || {}))

export const UNITS = RAW.flatMap(t => t.units.map((u, i) => ({ ...u, track: t.id, index: i })))

// Grammar points: each unit's guide (tip). `anchors` are the Chinese pieces of the pattern in its title
// (既然…就 -> ['既然', '就']); `words` are the unit's words that are part of the pattern itself.
const cjk = str => str.match(/[\u4e00-\u9fff]+/g) || []
export const GRAMMAR = UNITS.filter(u => u.tip).map(u => {
  const anchors = cjk(u.tip.title)
  // Pattern, common mistake and more examples: data/grammar.js. A unit that is not in there yet still works.
  const extra = EXTRA[u.id] || { form: u.tip.title, uses: new RegExp(anchors.join('|')), more: [] }
  return {
    id: u.id, unit: u, track: u.track, level: u.level, title: u.tip.title, tip: u.tip, anchors,
    words: u.words.filter(([h]) => anchors.some(a => a.includes(h))).map(w => w[0]),
    ...extra, examples: [...u.tip.examples, ...extra.more],
  }
})
const GRAMMAR_WORDS = new Set(GRAMMAR.flatMap(g => g.words.map(h => g.unit.id + ':' + h)))

export const ALL_WORDS = UNITS.flatMap(u =>
  u.words.map(([h, p, e]) => ({ h, p, e, unit: u.id, track: u.track, level: u.level, ...(GRAMMAR_WORDS.has(u.id + ':' + h) ? { grammar: true } : {}) }))
)
// A word can appear in more than one track; progress is shared (keyed by hanzi).
export const WORD_BY_ID = {}
for (const w of ALL_WORDS) if (!WORD_BY_ID[w.h]) WORD_BY_ID[w.h] = w
export const UNIQUE_WORDS = Object.values(WORD_BY_ID)

export const STORIES = RAW.flatMap(t => (t.stories || []).map(s => ({ ...s, track: t.id })))

// Each unit -> Learn I, Learn II (6 words each) + Unit review (all words + sentences).
export const LESSONS = UNITS.flatMap(u => {
  const ws = ALL_WORDS.filter(w => w.unit === u.id)
  const half = Math.ceil(ws.length / 2)
  return [
    { id: `${u.id}-1`, unit: u, track: u.track, kind: 'learn', title: 'Learn I', words: ws.slice(0, half), tip: u.tip },
    { id: `${u.id}-2`, unit: u, track: u.track, kind: 'learn', title: 'Learn II', words: ws.slice(half) },
    { id: `${u.id}-3`, unit: u, track: u.track, kind: 'review', title: 'Unit review', words: ws },
  ]
})
export const LESSON_BY_ID = Object.fromEntries(LESSONS.map(l => [l.id, l]))
export const lessonsFor = trackId => LESSONS.filter(l => l.track === trackId)
export const unitsFor = trackId => UNITS.filter(u => u.track === trackId)
