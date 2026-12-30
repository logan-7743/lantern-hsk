import { describe, expect, test } from 'vitest'
import { gradeFrom, intervalDays, isDue, migrate, retrievability, review } from '../../src/lib/fsrs'

const DAY = 864e5, NOW = Date.UTC(2026, 0, 15, 12)

describe('review schedule', () => {
  test('recall is 90% when the stability runs out', () => expect(retrievability(7, 7)).toBeCloseTo(0.9))
  test('a better grade never comes back sooner', () => {
    const due = [1, 2, 3, 4].map(g => review(null, g, NOW).dueAt)
    expect(due).toEqual([...due].sort((a, b) => a - b))
  })
  test('a wrong answer comes back in about ten minutes', () => expect(review(null, 1, NOW).dueAt - NOW).toBe(10 * 60e3))
  test('remembering on time makes the gap longer, forgetting makes the memory weaker', () => {
    const first = review(null, 3, NOW)
    const later = first.dueAt
    expect(review(first, 3, later).s).toBeGreaterThan(first.s)
    const lapse = review(first, 1, later)
    expect(lapse.s).toBeLessThanOrEqual(first.s)
    expect(lapse.lapses).toBe(1)
  })
  test('gaps stay between a day and a year', () => {
    expect(intervalDays(0.1, 3)).toBe(1)
    expect(intervalDays(1e6, 4)).toBe(365)
  })
  test('due only once the time has come', () => {
    const w = review(null, 3, NOW)
    expect(isDue(w, NOW)).toBe(false)
    expect(isDue(w, NOW + 30 * DAY)).toBe(true)
    expect(isDue(undefined, NOW)).toBe(false)
  })
  test('old records keep their history', () => expect(migrate({ box: 3, right: 4, wrong: 1 }, NOW)).toMatchObject({ s: 4, reps: 5, lapses: 1 }))
  test('speed changes the grade, a wrong answer is always Again', () => {
    expect(gradeFrom(false, { ms: 500 })).toBe(1)
    expect(gradeFrom(true, { ms: 500 })).toBe(4)
    expect(gradeFrom(true, { ms: 20000 })).toBe(2)
    expect(gradeFrom(true)).toBe(3)
  })
})
