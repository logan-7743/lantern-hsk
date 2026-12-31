import { expect, test } from 'vitest'
import { addGameAnswers } from '../../src/lib/game'
import { defaultState } from '../../src/lib/store'
import { WORD_BY_ID } from '../../src/data/index'

const [a, b] = Object.keys(WORD_BY_ID), T = Date.now() - 36e5
test('game answers move the review schedule, from the time they were given', () => {
  const s = addGameAnswers(defaultState, [{ w: a, kind: 'crit', t: T, k: 'produce' }, { w: b, kind: 'slow', t: T, k: 'listen' }, { w: '不在课程里', kind: 'crit', t: T, k: 'produce' }], 'dev001')
  expect(s.words[a]).toMatchObject({ right: 1, wrong: 0, last: T })
  expect(s.words[a].dueAt).toBeGreaterThan(Date.now())
  expect(s.words[b]).toMatchObject({ right: 0, wrong: 1, dueAt: T + 6e5 })
  expect(Object.keys(s.words)).toHaveLength(2)
  expect(s.answers.log.map(e => e.o)).toEqual([1, 2])
  expect(s.xp).toBe(1)
})
test('the same answer twice, or one older than the last review, changes nothing', () => {
  const got = [{ w: a, kind: 'crit', t: T, k: 'produce' }], s = addGameAnswers(defaultState, got, 'dev001')
  expect(addGameAnswers(s, got, 'dev001')).toBe(s)
  expect(addGameAnswers(s, [{ ...got[0], kind: 'miss', t: T - 1 }], 'dev001')).toBe(s)
})
