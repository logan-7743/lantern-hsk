import { describe, expect, it } from 'vitest'
import { addAnswer, entryOf, mistakes, SOURCES } from '../../src/lib/answers'
import { OFF, canAsk, dictate, dictationScore, gradeLine, isHidden, pieces, readNumber, startOf, stopAt } from '../../src/lib/dictation'

const cue = (zh, start, end, more) => ({ zh, start, end, ...more })
const pts = (got, of) => ({ got, of, chars: true })
const cues = [
  cue('今天星期五。', 1, 2),
  cue('你好，小子。', 2.02, 3, { en_audio: true }),
  cue('不卖。', 3.02, 4),
  cue('好！', 5, 5.5),
  cue('合同先暂停。', 6, 7, { ask: false }),
  cue('先去医院。', 8, 9),
]
const run = (s, ...as) => as.reduce((x, a) => dictate(x, { cues, ...a }), s)
const on = (t = 0) => run(OFF, { type: 'on', t })

describe('which lines are asked', () => {
  it('leaves out English audio, lines given away by the picture and one-character lines', () => {
    expect(cues.map(canAsk)).toEqual([true, false, true, false, false, true])
    expect(canAsk(cue('Ummm……', 0, 1))).toBe(false)
    expect(canAsk(undefined)).toBe(false)
  })
  it('stops after the line and always before the next one', () => {
    for (let k = 0; k < cues.length; k++) {
      expect(stopAt(cues, k)).toBeGreaterThan(cues[k].end - 0.1)
      if (cues[k + 1]) expect(stopAt(cues, k)).toBeLessThan(cues[k + 1].start)
    }
    expect(startOf(cues, 2)).toBe(3) // no lead-in: the line before ends there
    expect(startOf(cues, 5)).toBe(7.85)
  })
})

describe('the switch', () => {
  it('goes line by line: stop, answer, continue', () => {
    let s = on()
    expect(s).toMatchObject({ on: true, line: 0, phase: 'watch' })
    s = run(s, { type: 'reach' })
    expect(s.phase).toBe('answer')
    s = run(s, { type: 'answer', points: pts(4, 5) })
    expect(s).toMatchObject({ phase: 'result', line: 0 })
    s = run(s, { type: 'next' })
    expect(s).toMatchObject({ phase: 'watch', line: 2 }) // the English line is not asked
  })
  it('switched on in the middle of a line, starts with the next one', () => {
    expect(on(1.5).line).toBe(2)
    expect(on(4.5).line).toBe(5)
    expect(on(9.5).line).toBe(-1)
  })
  it('switched off while a line is waiting, nothing is left behind; on again, it goes on from the next line', () => {
    let s = run(on(), { type: 'reach' }, { type: 'off' })
    expect(s).toMatchObject({ on: false, line: -1, phase: 'watch', res: {} })
    expect(run(s, { type: 'reach' })).toBe(s) // no more stops
    s = run(s, { type: 'on', t: 1.9 })
    expect(s.line).toBe(2)
  })
  it('a skipped line is not counted, and can be tried again by going back to it', () => {
    let s = run(on(), { type: 'reach' }, { type: 'skip' })
    expect(s.line).toBe(2)
    expect(dictationScore(s.res).lines).toBe(0)
    expect(run(s, { type: 'seek', t: 0 }).line).toBe(0)
    s = run(s, { type: 'seek', k: 5 })
    expect(s).toMatchObject({ line: 5, res: { 0: 'skip' } })
  })
  it('an answered line is not asked twice, until the episode is started again', () => {
    const s = run(on(), { type: 'reach' }, { type: 'answer', points: pts(5, 5) }, { type: 'next' }, { type: 'seek', t: 0 })
    expect(s.line).toBe(2)
    expect(run(s, { type: 'restart' })).toMatchObject({ line: 0, res: {} })
  })
})

describe('what is hidden', () => {
  const hidden = s => cues.map((_, k) => isHidden(s, cues, k))
  it('every line still to be asked, and nothing else', () => {
    expect(hidden(OFF)).toEqual(cues.map(() => false))
    expect(hidden(on())).toEqual([true, false, true, false, false, true])
    expect(hidden(run(on(), { type: 'reach' }))[0]).toBe(true)
    expect(hidden(run(on(), { type: 'reach' }, { type: 'answer', points: pts(0, 5) }))).toEqual([false, false, true, false, false, true])
    expect(hidden(on(1.5))[0]).toBe(false) // already seen when dictation was switched on
  })
})

describe('grading', () => {
  it('asks for the Chinese characters only', () => {
    expect(gradeLine('Rex说，这个城市没人要我们。', '说这个城市没人要我们')).toMatchObject({ score: 1, total: 10 })
    expect(gradeLine('Ummm……眼镜。', '眼镜').score).toBe(1)
  })
  it('takes numbers either way, and 他/她/它 as the same', () => {
    expect([5, 10, 18, 30, 106, 149, 1035, 9999].map(n => readNumber(String(n)))).toEqual(['五', '十', '十八', '三十', '一百零六', '一百四十九', '一千零三十五', '九千九百九十九'])
    expect(gradeLine('钱只够三十天。', '钱只够30天').score).toBe(1)
    expect(gradeLine('合同第9条。', '合同第九条').score).toBe(1)
    const d = gradeLine('她走了。', '他走了')
    expect(d.score).toBe(1)
    expect(d.target[0].c).toBe('她') // still shown as it was said
  })
  it('marks what was missed on the line as it is written', () => {
    const d = gradeLine('不卖。四声。', '不买四声')
    expect(d).toMatchObject({ hit: 3, total: 4 })
    expect(d.line.map(x => x.c).join('')).toBe('不卖。四声。')
    expect(d.line.filter(x => !x.ok).map(x => x.c)).toEqual(['卖'])
    expect(gradeLine('不卖。', '')).toMatchObject({ hit: 0, total: 2 })
    expect(pieces('第10条')).toEqual([{ src: '第', t: '第' }, { src: '10', t: '十' }, { src: '条', t: '条' }])
  })
  it('typing more than was said does not pay', () => {
    expect(gradeLine('不卖。', '不买不卖不来')).toMatchObject({ hit: 2, points: pts(0, 2), score: 0 })
    expect(gradeLine('我不卖。', '我不买')).toMatchObject({ points: pts(2, 3) })
    expect(gradeLine('我不卖。', '我不卖了')).toMatchObject({ points: pts(2, 3) })
  })
  it('scores the share of characters over the lines attempted', () => {
    expect(dictationScore({})).toMatchObject({ lines: 0, pct: null })
    expect(dictationScore({ 0: pts(5, 5), 2: 'skip', 5: pts(0, 4) })).toEqual({ lines: 2, pct: 56 })
    expect(dictationScore({ 0: pts(299, 300) }).pct).toBe(99)
  })
})

it('Insights knows the source', () => {
  const e = entryOf({ s: 'tdict', k: 'listen', q: '今天星期五。', o: 0, c: '今天', p: [2, 5], w: ['今天', '-星期五'] }, 'd1')
  const m = mistakes(addAnswer({}, e).answers, 'tdict')
  expect(SOURCES.tdict).toBeTruthy()
  expect(m.n).toBe(1)
  expect(m.missed.map(x => x.q)).toContain('星期五')
})
