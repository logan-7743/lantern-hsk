import { readFileSync } from 'node:fs'
import { describe, expect, test } from 'vitest'
import { ALL_WORDS, LESSONS, STORIES, UNITS, WORD_BY_ID } from '../../src/data/index'
import UNIT_CHATS from '../../src/data/unit-chats'
import SCENES from '../../src/data/scenes'
import { CHANNELS, REGISTERS } from '../../src/data/scenarios'
import { buildLesson } from '../../src/lib/exercises'
import { mergeState } from '../../src/lib/merge'
import { charsOf, finishStep, matchStories, stepsFor, stepsOpen, warmUps } from '../../src/lib/stations'
import { defaultState } from '../../src/lib/store'

const unit = UNITS[0]

describe('the steps of a unit', () => {
  test('every unit has a grammar drill, texting, characters and the game, with ids that never repeat', () => {
    const all = UNITS.flatMap(stepsFor)
    expect(new Set(all.map(s => s.id)).size).toBe(all.length)
    for (const u of UNITS) expect(stepsFor(u).map(s => s.kind), u.id).toEqual(expect.arrayContaining(['grammar', 'chat', 'chars', 'game']))
  })
  test('each story is on the path once, in its own track', () => {
    const placed = Object.entries(matchStories())
    expect(placed.map(([, s]) => s.id).sort()).toEqual(STORIES.map(s => s.id).sort())
    for (const [id, s] of placed) expect(UNITS.find(u => u.id === id).track).toBe(s.track)
  })
  test('they open after Learn II and a finished one keeps its best score', () => {
    expect(stepsOpen(defaultState, unit)).toBe(false)
    expect(stepsOpen({ ...defaultState, completed: { [`${unit.id}-2`]: { best: 1 } } }, unit)).toBe(true)
    const id = stepsFor(unit)[0].id, s = finishStep(finishStep(defaultState, id, 0.9, 1), id, 0.5, 2)
    expect(s.stations[id]).toEqual({ t: 2, best: 0.9, times: 2 })
    expect(mergeState({ ...defaultState, stations: { [id]: { t: 1, best: 0.4, times: 1 } } }, s, null).stations[id].best).toBe(0.9)
  })
  test('the characters come from the unit’s words', () => {
    for (const u of UNITS) { const cs = charsOf(u); expect(cs.length, u.id).toBeGreaterThan(0); for (const c of cs) expect(u.words.some(([h]) => h.includes(c)), u.id + c).toBe(true) }
  })
})

describe('texting situations of the units', () => {
  test('one for every unit, built on that unit’s words', () => {
    expect(Object.keys(UNIT_CHATS).sort()).toEqual(UNITS.map(u => u.id).sort())
    for (const u of UNITS) {
      const c = UNIT_CHATS[u.id], own = u.words.map(w => w[0])
      expect(CHANNELS[c.channel] && REGISTERS[c.register], u.id).toBeTruthy()
      expect(c.goals, u.id).toHaveLength(3)
      expect(c.words.length, u.id).toBeGreaterThanOrEqual(5)
      expect(c.words.filter(w => !own.includes(w)), u.id).toEqual([])
      for (const k of ['title', 'who', 'role', 'me', 'brief']) expect(c[k], `${u.id} ${k}`).toBeTruthy()
      if (c.opener) expect(c.opener, u.id).toHaveLength(2)
    }
  })
})

describe('scenes of the series', () => {
  const subs = n => JSON.parse(readFileSync(`public/theater-video/series-ep0${n}.subs.json`, 'utf8')).cues
  test('each is a real stretch of an episode, attached to a unit, with words that are said in it', () => {
    expect(new Set(SCENES.map(s => s.id)).size).toBe(SCENES.length)
    for (const s of SCENES) {
      const lines = subs(s.ep).filter(c => c.i >= s.from && c.i <= s.to), text = lines.map(c => c.zh).join('')
      expect(lines.length, s.id).toBeGreaterThan(3)
      const secs = lines[lines.length - 1].end - lines[0].start
      expect(secs > 20 && secs < 110, `${s.id} is ${secs}s`).toBe(true)
      expect(UNITS.find(u => u.id === s.unit)?.track, s.id).toBe(s.track)
      for (const w of s.words) expect(WORD_BY_ID[w] && text.includes(w), `${s.id} ${w}`).toBeTruthy()
      expect(s.questions.length, s.id).toBeGreaterThanOrEqual(2)
      for (const q of s.questions) expect(q.options[q.answer], `${s.id} ${q.q}`).toBeTruthy()
    }
  })
  test('no two scenes share a line', () => {
    for (const a of SCENES) for (const b of SCENES) if (a !== b && a.ep === b.ep) expect(a.to < b.from || b.to < a.from, `${a.id} ${b.id}`).toBe(true)
  })
  test('the warm-up asks how to say the scene’s words', () => {
    for (const s of SCENES) for (const q of warmUps(s)) { expect(q.options[q.answer]).toBe(q.word); expect(new Set(q.options).size).toBe(q.options.length) }
  })
})

describe('review inside lessons', () => {
  const learn = LESSONS.find(l => l.kind === 'learn' && l.unit.index === 1), review = LESSONS.find(l => l.kind === 'review' && l.unit.index === 1)
  const earlier = ALL_WORDS.filter(w => w.track === learn.track && w.unit !== learn.unit.id).slice(0, 12)
  const stats = Object.fromEntries(earlier.map(w => [w.h, { right: 1, wrong: 3, last: Date.now() - 864e5, hist: [] }]))
  test('a Learn lesson opens with up to three words that are due', () => {
    const ex = buildLesson(learn, 'mixed', {}, { due: earlier, earlier, stats })
    const warm = ex.filter(e => e.why?.includes('due from an earlier lesson'))
    expect(warm).toHaveLength(3)
    expect(ex.findIndex(e => e.type === 'teach')).toBeGreaterThan(ex.indexOf(warm[2]))
  })
  test('the unit review also brings back words of earlier units', () => {
    const ex = buildLesson(review, 'mixed', {}, { due: [], earlier, stats })
    expect(ex.filter(e => e.why?.includes('earlier unit')).length).toBeGreaterThan(0)
    expect(ex.some(e => e.word?.unit === review.unit.id)).toBe(true)
    expect(ex.some(e => e.type === 'transcribe' || e.type === 'sentence')).toBe(true)
  })
})

describe('a book along its track', () => {
  test('the six chapters of 西游记 sit on the last six units of Study & Culture, in order', () => {
    const steps = UNITS.filter(u => u.track === 'culture').map(u => stepsFor(u).find(s => s.kind === 'book')?.chapter.id)
    expect(steps).toEqual([undefined, undefined, 'xyj-01', 'xyj-02', 'xyj-03', 'xyj-04', 'xyj-05', 'xyj-06'])
    expect(UNITS.filter(u => u.track !== 'culture').some(u => stepsFor(u).some(s => s.kind === 'book'))).toBe(false)
  })
})
