import { describe, expect, test } from 'vitest'
import { LESSONS, STORIES, TRACK_BY_ID, UNITS, unitsFor } from '../../src/data/index'
import { FIRST_CHATS } from '../../src/data/scenarios'
import { cardsToText, parseCards } from '../../src/lib/cards'
import { buildLesson, buildTestOut, FOCUS_MODES } from '../../src/lib/exercises'
import { stripTones, toneVariants } from '../../src/lib/pinyin'
import { buildStage, nextLevel, summarize } from '../../src/lib/placement'
import { diffZh } from '../../src/lib/transcribe'
import * as placement from '../../src/data/placement/index'

const goodChoice = e => e.type !== 'choice' || (e.answer >= 0 && e.answer < e.options.length && new Set(e.options.map(o => o.label)).size === e.options.length)

describe('course content', () => {
  test('ids are unique', () => {
    for (const list of [LESSONS, UNITS, STORIES]) expect(new Set(list.map(x => x.id)).size).toBe(list.length)
  })
  test('beginners start in a track whose first unit is HSK 3', () => {
    const first = FIRST_CHATS.find(f => f.pick === 'new')
    expect(TRACK_BY_ID[first.track]).toBeTruthy()
    expect(unitsFor(first.track)[0].level).toBe(3)
  })
})

describe('building lessons', () => {
  test.each(FOCUS_MODES.map(m => m.id))('every lesson can be built in %s mode', mode => {
    for (const l of LESSONS) {
      const ex = buildLesson(l, mode)
      expect(ex.length, l.id).toBeGreaterThan(3)
      expect(ex.filter(e => !goodChoice(e)), l.id).toEqual([])
    }
  })
  test('a word marked too easy is not taught again', () => {
    const l = LESSONS.find(x => x.kind === 'learn'), h = l.words[0].h
    const taught = ex => ex.filter(e => e.type === 'teach').map(e => e.word.h)
    expect(taught(buildLesson(l))).toContain(h)
    expect(taught(buildLesson(l, 'mixed', { [h]: { r: 'easy' } }))).not.toContain(h)
  })
  test('a test-out never teaches', () => expect(buildTestOut(UNITS.slice(0, 2)).some(e => e.type === 'teach')).toBe(false))
})

describe('checking answers', () => {
  test('punctuation does not count in dictation', () => expect(diffZh('你好，我是小雨。', '你好我是小雨').exact).toBe(true))
  test('missed and extra characters are found', () => {
    expect(diffZh('我想吃面条', '我想面条')).toMatchObject({ hit: 4, total: 5, exact: false })
    expect(diffZh('你好', '你们好')).toMatchObject({ score: 1, extra: 1, exact: false })
    expect(diffZh('你好', '')).toMatchObject({ score: 0, exact: false })
  })
  test('pinyin tones', () => {
    expect(stripTones('Xínglixiāng')).toBe('xinglixiang')
    const v = toneVariants('càidān')
    expect(v).toHaveLength(3)
    expect(v).not.toContain('càidān')
    expect(v.every(x => stripTones(x) === 'caidan')).toBe(true)
  })
  test('pasted flashcards survive a round trip, without duplicates', () => {
    const cards = parseCards('# my deck\n你好 | hello | greeting\n谢谢\tthanks\n你好 | again\nbroken line')
    expect(cards.map(c => c.front)).toEqual(['你好', '谢谢'])
    expect(parseCards(cardsToText(cards))).toEqual(cards)
  })
})

describe('placement test', () => {
  const banks = Object.values(placement).find(x => x && typeof x === 'object' && x.food)
  test('shuffled options keep the right answer', () => {
    for (const bank of Object.values(banks)) for (const level of [2, 3, 4, 5]) {
      const stage = buildStage(bank, level)
      expect(stage).toHaveLength(7)
      for (const q of stage) { const o = bank.find(i => i.id === q.id); expect(q.options[q.answer]).toBe(o.options[o.answer]) }
    }
  })
  test('moves up, down, or stops', () => {
    expect(nextLevel(3, 6, 7, [3])).toBe(4)
    expect(nextLevel(3, 3, 7, [3])).toBe(2)
    expect(nextLevel(3, 5, 7, [3])).toBe(null)
    expect(nextLevel(3, 7, 7, [3, 4])).toBe(null)
    expect(nextLevel(5, 7, 7, [5])).toBe(null)
  })
  test('the result is the level after the last solid one', () => {
    const at = (level, right) => Array.from({ length: 7 }, (_, i) => ({ level, skill: 'vocab', correct: i < right }))
    expect(summarize([...at(3, 7), ...at(4, 2)]).study).toBe(4)
    expect(summarize([...at(3, 0), ...at(2, 0)]).study).toBe(2)
    expect(summarize([...at(5, 7), ...at(4, 7), ...at(3, 7)]).label).toBe('HSK 5+')
  })
})
