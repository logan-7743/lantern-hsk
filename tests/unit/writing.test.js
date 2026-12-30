import { describe, expect, test } from 'vitest'
import { CHARS, answerWriting, blank, canWrite, dueWriting, findChars, pickWriting, wordFor, writingOrder, writingSteps, wroteIt } from '../../src/lib/writing'
import { missingStrokes, strokeChars } from '../../scripts/strokes.mjs'
import { mergeState } from '../../src/lib/merge'
import { defaultState } from '../../src/lib/store'

const DAY = 864e5
describe('writing', () => {
  test('every character has a stroke file, and only those are published', () => {
    expect(missingStrokes).toEqual([])
    expect([...strokeChars].sort()).toEqual([...CHARS].sort())
  })
  test('every character has a word that asks for it, and the blank hides it', () => {
    for (const c of CHARS) { const w = wordFor(c); expect(w.h).toContain(c); expect(blank(w.h, c)).not.toContain(c) }
    expect(wordFor('理', { 管理: {} }).h).toBe('管理')
  })
  test('right answers space out, early practice does not, a miss comes straight back', () => {
    let m = answerWriting({}, '理', true, 0)
    expect(m['理']).toMatchObject({ ok: 1, due: DAY })
    expect(answerWriting(m, '理', true, 100)['理']).toMatchObject({ ok: 1, due: DAY, reps: 2 })
    m = answerWriting(m, '理', true, DAY)
    expect(m['理']).toMatchObject({ ok: 2, due: 4 * DAY })
    expect(canWrite(m['理'])).toBe(true)
    m = answerWriting(m, '理', false, DAY + 5)
    expect(m['理']).toMatchObject({ ok: 0, due: DAY + 5 })
    expect(dueWriting(m, DAY + 5)).toEqual(['理'])
  })
  test('due characters come first, then new ones from studied words', () => {
    const s = { writing: { 心: { ok: 1, last: 1, due: 1 }, 理: { ok: 1, last: 1, due: 9e15 } }, words: { 管理: { last: 5 } }, track: 'food' }
    const p = pickWriting(s)
    expect(p.slice(0, 2)).toEqual(['心', '管'])
    expect(p).not.toContain('理')
    expect(new Set(p).size).toBe(5)
    expect(new Set(writingOrder(s.words, 'food')).size).toBe(CHARS.length)
  })
  test('a new character is traced, then written one step later', () => {
    expect(writingSteps(['心', '理', '学'], { 心: {} }).map(s => s.c + s.kind[0])).toEqual(['心m', '理t', '学t', '理m', '学m'])
    expect(writingSteps(['理'], { 理: {} }, true).map(s => s.kind)).toEqual(['trace', 'memory'])
  })
  test('grading, and finding a character', () => {
    expect([wroteIt(1, 3), wroteIt(2, 3), wroteIt(2, 11), wroteIt(0, 5, true)]).toEqual([true, false, true, false])
    expect(findChars('理由', CHARS).sort()).toEqual(['理', '由'].sort())
    expect(findChars('liyou', CHARS)).toContain('理')
    expect(findChars('psychology', CHARS)).toContain('心')
    expect(findChars('zzz', CHARS)).toEqual([])
  })
  test('two devices: the newest attempt wins', () => {
    const at = last => ({ ...defaultState, writing: { 理: { ok: last, reps: 1, last, due: 0 } } })
    expect(mergeState(at(1), at(2), { xp: 0, dailyXp: {} }).writing['理'].last).toBe(2)
  })
})
