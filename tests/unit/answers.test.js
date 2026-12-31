import { describe, expect, test } from 'vitest'
import { DUNNO, ITEMS, LOG, LOOKUP, RIGHT, WRONG, addAnswer, entryOf, mistakes, percent } from '../../src/lib/answers'
import { analyticsReport } from '../../src/lib/analytics'
import { buildSmart } from '../../src/lib/exercises'
import { mergeState } from '../../src/lib/merge'
import { defaultState, resetProgress } from '../../src/lib/store'
import { WORD_BY_ID } from '../../src/data/index'

let clock = 1000
const put = (s, a, dev = 'aaaaaa', t = ++clock) => addAnswer(s, entryOf({ s: 'lesson', k: 'recog', q: '菜单', o: RIGHT, l: 3, ...a }, dev, t))
const all = (s, ...list) => list.reduce((x, a) => put(x, a), s)
const of = (s, q, src) => mistakes(s.answers, src).missed.find(m => m.q === q)

describe('the answer record', () => {
  test('keeps what was answered instead, and "I don’t know" apart from wrong', () => {
    const s = all(defaultState, { o: WRONG, c: '服务员' }, { o: WRONG, c: '服务员' }, { o: DUNNO }, { o: RIGHT })
    expect(of(s, '菜单')).toMatchObject({ missed: 3, wrong: 2, dunno: 1, tries: 4, instead: [['服务员', 2]] })
    expect(s.answers.log).toHaveLength(4)
  })
  test('second tries, unchecked answers and look-ups are kept but not counted', () => {
    const s = all(defaultState, { o: WRONG, c: 'x' }, { o: RIGHT, n: true }, { o: WRONG, c: 'y', u: true }, { s: 'look', o: LOOKUP }, { s: 'look', o: LOOKUP })
    expect(s.answers.log).toHaveLength(5)
    expect(mistakes(s.answers)).toMatchObject({ n: 1, right: 0, looked: [['菜单', 2]] })
  })
  test('a dictated line is one answer; the words in it are listed as heard or missed', () => {
    const s = put(defaultState, { k: 'listen', q: '服务员拿菜单', o: WRONG, c: '服务员', w: ['服务员', '-菜单'], p: [3, 6] })
    const m = mistakes(s.answers)
    expect(m.n).toBe(1)
    expect(of(s, '菜单')).toMatchObject({ missed: 1, tries: 1 })
    expect(of(s, '服务员')).toBeUndefined()
  })
  test('a word map counts each word asked for', () => {
    const s = put(defaultState, { s: 'map', k: 'recall', q: '理', o: DUNNO, p: [2, 3], w: ['理由', '管理', '-经理'] })
    expect(mistakes(s.answers).skills.recall).toEqual([2, 0, 1])
    expect(of(s, '经理').missed).toBe(1)
  })
  test('texting corrections are listed without an accuracy', () => {
    const s = put(defaultState, { s: 'chat', k: 'text', q: '我明天去', c: '我明天去了', o: WRONG, a: 'No 了' })
    expect(mistakes(s.answers)).toMatchObject({ n: 0, sources: ['chat'] })
    expect(of(s, '我明天去').instead).toEqual([['我明天去了', 1]])
  })
  test('sources can be looked at one by one, and few answers give no percentage', () => {
    const s = all(defaultState, { o: WRONG }, { s: 'story', q: '为什么？', k: 'read' })
    expect(mistakes(s.answers, 'story')).toMatchObject({ n: 1, missed: [] })
    expect(percent([4, 1, 0])).toBeNull()
    expect(percent([8, 1, 1])).toBe(80)
  })
  test('the log and the item list are capped, and missed items outlast the others', () => {
    let s = put(defaultState, { q: 'missed', o: WRONG })
    for (let i = 0; i < ITEMS + 20; i++) s = put(s, { q: `w${i}` })
    expect(s.answers.log).toHaveLength(LOG)
    expect(Object.keys(s.answers.sum.aaaaaa.q)).toHaveLength(ITEMS)
    expect(of(s, 'missed').missed).toBe(1)
    expect(mistakes(s.answers).n).toBe(ITEMS + 21)
  })
  test('progress saved before the record existed still works', () => {
    const old = { ...defaultState }; delete old.answers
    expect(mistakes(old.answers).n).toBe(0)
    expect(mistakes(put(old, { o: WRONG }).answers).n).toBe(1)
    expect(mergeState(old, put(old, {}), null).answers.log).toHaveLength(1)
    expect(mergeState(old, old, null).answers).toBeUndefined()
  })
  test('the copied report names the mistakes', () => {
    const r = analyticsReport({ ...all(defaultState, { o: WRONG, c: '服务员' }) }, WORD_BY_ID)
    expect(r).toContain('missed 1 of 1, answered “服务员” · Lessons')
  })
  test('a missed word with no record of its own can still be practised', () => {
    expect(buildSmart([WORD_BY_ID['菜单']], {}).exercises.length).toBeGreaterThan(0)
  })
})

describe('merging the record from two devices', () => {
  const base = { xp: 0, dailyXp: {} }
  const phone = s => put(s, { o: WRONG, c: '服务员' }, 'phone1'), mac = s => put(s, { o: WRONG, c: '服务员' }, 'mac001')

  test('nothing is lost and nothing is counted twice, in any order', () => {
    const start = put(defaultState, { o: WRONG }, 'mac001')
    const a = phone(phone(start)), b = mac(start)
    const m = mergeState(a, b, base)
    expect(m.answers.log).toHaveLength(4)
    expect(of(m, '菜单')).toMatchObject({ missed: 4, instead: [['服务员', 3]] })
    expect(mergeState(b, a, base).answers).toEqual(m.answers)
    for (const again of [a, b, m, start]) expect(mergeState(m, again, base).answers).toEqual(m.answers)
  })
  test('Reset clears it for good, and keeps what another device does afterwards', () => {
    const cloud = phone(defaultState)
    const reset = resetProgress(cloud); reset.answers.since = clock + 5
    expect(mergeState(cloud, reset, base).answers).toMatchObject({ log: [], sum: {} })
    clock += 10
    const later = phone(cloud), m = mergeState(reset, later, base)
    expect(mistakes(m.answers).n).toBe(1)
    expect(mergeState(m, later, base).answers).toEqual(m.answers)
  })
})
