import { describe, expect, test } from 'vitest'
import { fullSentence } from '../../site/build.mjs'
import { UNITS } from '../../src/data/index'
import WRITTEN from '../../src/data/written'
import { examplesOf } from '../../src/lib/examples'
import { MAPS, wordsOf } from '../../src/lib/wordmap'

const words = [...new Set(MAPS.flatMap(c => wordsOf(c).map(w => w.h)))]

describe('example sentences on the word map', () => {
  test('data/written.js is up to date (if not: node scripts/build-examples.mjs)', () => {
    const want = Object.fromEntries(UNITS.flatMap(u => u.sentences).map(s => { const { zh, py } = fullSentence(s); return [s[0].join(''), [zh, py]] }))
    expect(WRITTEN).toEqual(want)
  })
  test('every example has the word, pinyin and English', () => {
    let some = 0
    for (const h of words) for (const x of examplesOf(h, 99)) {
      some++
      expect(x.zh, h).toContain(h)
      expect(x.py, x.zh).toMatch(/[āáǎàēéěèīíǐìōóǒòūúǔùǖǘǚǜ]/)
      expect(x.en.length, x.zh).toBeGreaterThan(0)
    }
    expect(some).toBeGreaterThan(200)
  })
  test('practice sentences come first, two at most, and a word without one gets nothing', () => {
    expect(examplesOf('生日')[0]).toMatchObject({ zh: '你能来参加我的生日晚会吗？', en: 'Can you come to my birthday party?' })
    expect(words.every(h => examplesOf(h).length <= 2)).toBe(true)
    expect(examplesOf('理智')).toEqual([])
  })
  test('a word inside another word, or with another meaning, is not an example', () => {
    expect(examplesOf('运动', 99).some(x => x.zh.includes('运动鞋'))).toBe(false)
    expect(examplesOf('关系', 99).some(x => x.zh.includes('没关系'))).toBe(false)
    expect(examplesOf('过去', 99).some(x => x.zh.includes('跑过去'))).toBe(false)
  })
  test('pinyin the converter gets wrong', () => {
    expect(WRITTEN['既然你有空就帮我收拾一下'][1]).toContain('yǒu kòng')
    expect(WRITTEN['你去过这个城市吗'][1]).toContain('qù guo')
    expect(WRITTEN['服务员我们想看一下菜单'][0]).toMatch(/。$/)
  })
})
