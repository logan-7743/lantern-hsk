import { describe, expect, test } from 'vitest'
import { accuracyOf, better, dictated, missedIn, percent } from '../../src/lib/score'
import { diffZh } from '../../src/lib/transcribe'
import { buildStoryDictation } from '../../src/lib/exercises'
import { STORIES } from '../../src/data/index'

const line = (text, typed) => dictated(diffZh(text, typed))
describe('scores', () => {
  test('dictation counts characters, not perfect lines', () => {
    const s = { a: line('今天天气很好我们去公园', '今天天气很好我们去公圆'), b: line('你想喝什么', '你想喝什么') }
    expect(accuracyOf(s)).toBeCloseTo(15 / 16)
    expect(missedIn(s)).toEqual(['a'])
  })
  test('a given-up line gets nothing, and extra characters cost something', () => {
    expect(accuracyOf({ a: line('你好吗', '') })).toBe(0)
    expect(line('你好吗', '你好吗啊')).toMatchObject({ got: 2, of: 3 })
    expect(line('好', '一二三四')).toMatchObject({ got: 0 })
  })
  test('他, 她 and 它 sound the same, so any of them is right', () => expect(diffZh('她喜欢它', '他喜欢他').exact).toBe(true))
  test('mixed with other questions, each question weighs the same', () =>
    expect(accuracyOf({ a: { got: 1, of: 1 }, b: { got: 0, of: 1 }, c: { got: 5, of: 10, chars: true } })).toBeCloseTo(0.5))
  test('going over a line again never lowers it', () => {
    const hi = { got: 9, of: 10 }, lo = { got: 2, of: 10 }
    expect(better(hi, lo)).toBe(hi); expect(better(lo, hi)).toBe(hi)
  })
  test('100% only when everything was right', () => { expect(percent(0.999)).toBe(99); expect(percent(1)).toBe(100); expect(accuracyOf({})).toBe(1) })
  test('dictated lines know their place in the story', () => {
    for (const s of STORIES) for (const e of buildStoryDictation(s, {})) expect(s.items[e.at].zh).toBe(e.text)
  })
})
