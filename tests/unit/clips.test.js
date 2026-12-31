import { describe, expect, test } from 'vitest'
import { alike, buildClips, distractors, hanOf, segments, suits } from '../../src/lib/clips'
import { RIGHT, addAnswer, entryOf, mistakes } from '../../src/lib/answers'

const V = { id: 'v1' }
// [start, end, Chinese, English]
const cues = rows => rows.map(([start, end, zh, en = 'Something.']) => ({ start, end, zh, en, tokens: [{ t: zh, p: 'x', e: 'x', hsk: 3 }] }))
const cut = rows => segments(V, cues(rows)).map(s => s.zh)

describe('cutting subtitles into lines', () => {
  test('neighbouring cues are joined until the thought ends', () => {
    expect(cut([[0, 1.2, '但我们园区里', 'But our office park'], [1.2, 2.4, '没有外卖柜', 'has no lockers.'], [2.4, 3.5, '所以我在门口', 'So I put'], [3.5, 4.8, '放了一个小推车', 'a cart by the door.']]))
      .toEqual(['但我们园区里 没有外卖柜', '所以我在门口 放了一个小推车'])
  })
  test('without punctuation, a pause or a linking word ends a line', () => {
    expect(cut([[0, 1.2, '我在这里住了', 'I lived here'], [1.2, 2.4, '两年多时间', 'for two years'], [3, 5.2, '现在的东西比较少', 'now I have less'], [5.2, 7.5, '但是我觉得很开心', 'but I am happy']]))
      .toEqual(['我在这里住了 两年多时间', '现在的东西比较少', '但是我觉得很开心'])
  })
  test('leaves out music, notes, labels, numbers, other scripts, and lines cut off or too long', () => {
    expect(cut([
      [0, 3, '♪ 我爱你中国 ♪'], [4, 7, '（外）即使乌云密布'], [8, 11, '当地人：掰的太大了'], [12, 15, '我有25个好朋友'], [16, 19, '这个很有feel的'],
      [20, 23, '今天吃饭的时候'], [24, 24.5, '好的好的好'], [30, 39, '这一句说了非常久的时间'], [40, 42, '短的'], [43, 45.2, '今天的天气真不错']]))
      .toEqual(['今天的天气真不错'])
  })
  test('nothing is asked where two people talk at once', () => {
    expect(cut([[0, 3, '今天的天气真不错'], [2.5, 5, '我也觉得很舒服'], [5.5, 8, '那我们出去走走吧']])).toEqual(['那我们出去走走吧'])
  })
  test('the padding stays clear of the neighbouring lines', () => {
    const [a, b] = segments(V, cues([[1, 4, '今天的天气真不错'], [4.1, 7, '我们出去走走吧']]))
    expect(a.from).toBeCloseTo(0.7); expect(a.to).toBeCloseTo(4.1)
    expect(b.from).toBeCloseTo(4); expect(b.to).toBeCloseTo(7.4)
  })
})

const LINES = ['今天的天气真不错', '我想点一杯热咖啡', '你把菜单给服务员', '他每天坐地铁上班', '这家饭馆人特别多', '周末我们去爬山吧', '老师让大家安静点', '妈妈买了很多水果']
const pool = ['v1', 'v2', 'v3', 'v4'].flatMap(id => segments({ id }, cues(LINES.map((zh, k) => [k * 5, k * 5 + 3, zh]))))
describe('choosing what to ask', () => {
  test('wrong answers are about as long, not alike, and never the same line from another video', () => {
    for (const s of pool) {
      const w = distractors(s, pool)
      expect(w).toHaveLength(3)
      expect(new Set([s, ...w].map(x => x.zh)).size).toBe(4)
      for (const x of w) { expect(alike(x.zh, s.zh)).toBeLessThan(0.5); expect(Math.abs(hanOf(x.zh).length - hanOf(s.zh).length)).toBeLessThanOrEqual(3) }
    }
    expect(alike('我们去吃饭', '我们去吃面')).toBe(0.8)
  })
  test('a session: at most three from a video, kept together, each with its own answer among four', () => {
    for (let n = 0; n < 20; n++) {
      const { questions, spare } = buildClips(pool, { n: 8 })
      expect(questions).toHaveLength(8)
      expect(spare.length).toBe(4)
      const ids = questions.map(q => q.video.id)
      expect(ids.filter((id, i) => id !== ids[i - 1])).toHaveLength(new Set(ids).size)
      for (const id of ids) expect(ids.filter(x => x === id).length).toBeLessThanOrEqual(3)
      for (const q of questions) { expect(q.options).toHaveLength(4); expect(q.options).toContain(q.zh) }
    }
  })
  test('known words, missed words and new lines come first; fast ones last', () => {
    const [s] = pool, hard = { ...s, tokens: s.tokens.map(t => ({ ...t, hsk: 6 })) }, fast = { ...s, end: s.start + 1 }
    expect(suits(s)).toBeGreaterThan(suits(hard))
    expect(suits(s)).toBeGreaterThan(suits(fast))
    expect(suits(s, { missed: new Set([s.zh]) })).toBeGreaterThan(suits(s))
    expect(suits(s, { heard: new Set([s.zh]) })).toBeLessThan(suits(hard))
  })
})

test('picking the right line does not count its words as heard; typing it does', () => {
  const words = v => mistakes(addAnswer(addAnswer({}, entryOf({ s: 'clip', k: 'listen', v, q: '你把菜单给服务员', o: RIGHT, w: ['菜单', '服务员'], p: v === 'type' ? [8, 8] : null }, 'a')),
    entryOf({ s: 'lesson', k: 'recog', q: '菜单', o: 0 }, 'a')).answers).missed[0].tries
  expect(words('pick')).toBe(1)
  expect(words('type')).toBe(1 + 1)
})
