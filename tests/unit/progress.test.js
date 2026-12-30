import { afterEach, beforeEach, describe, expect, test, vi } from 'vitest'
import { mergeState } from '../../src/lib/merge'
import { addActivity, addToVideoDeck, defaultState, dueWords, finishSession, liveStreak, recordAnswer, resetProgress } from '../../src/lib/store'

const state = (over = {}) => ({ ...defaultState, ...over })

describe('saving progress', () => {
  beforeEach(() => { vi.useFakeTimers(); vi.setSystemTime(new Date(2026, 0, 15, 12)) })
  afterEach(() => vi.useRealTimers())

  test('a finished lesson adds XP, keeps the best score and counts the day', () => {
    let s = finishSession(state(), { lessonId: 'u1-1', mode: 'mixed' }, 20, 0.9)
    s = finishSession(s, { lessonId: 'u1-1', mode: 'vocab' }, 10, 0.5)
    expect(s).toMatchObject({ xp: 30, streak: 1, dailyXp: { '2026-01-15': 30 } })
    expect(s.completed['u1-1']).toEqual({ best: 0.9, times: 2, modes: { mixed: true, vocab: true } })
    expect(s.sessions).toHaveLength(2)
  })
  test('the streak grows the next day and restarts after a gap', () => {
    const s = addActivity(state(), 5)
    vi.setSystemTime(new Date(2026, 0, 16, 12))
    expect(addActivity(s, 5).streak).toBe(2)
    vi.setSystemTime(new Date(2026, 0, 18, 12))
    expect(liveStreak(s)).toBe(0)
    expect(addActivity(s, 5).streak).toBe(1)
  })
  test('a missed word is due again within the hour', () => {
    let s = recordAnswer(state(), '菜单', false)
    s = recordAnswer(s, '服务员', true)
    expect(s.words['菜单']).toMatchObject({ right: 0, wrong: 1 })
    expect(dueWords(s, null, Date.now() + 3600e3)).toEqual(['菜单'])
  })
  test('saving the same word twice keeps one card', () => {
    const card = { id: 'a', front: '词', back: 'word' }
    const s = addToVideoDeck(addToVideoDeck(state(), card), card)
    expect(s.decks).toHaveLength(1)
    expect(s.decks[0].cards).toHaveLength(1)
  })
  test('reset clears progress but keeps settings and decks', () => {
    const s = resetProgress(state({ xp: 99, decks: [{ id: 'd' }], settings: { theme: 'dark' } }))
    expect(s).toMatchObject({ xp: 0, decks: [{ id: 'd' }], settings: { theme: 'dark' } })
  })
})

describe('merging two devices', () => {
  const day = '2026-01-15'
  const base = { xp: 100, dailyXp: { [day]: 10 } }

  test('XP earned on both devices adds up', () => {
    const m = mergeState(state({ xp: 120, dailyXp: { [day]: 30 } }), state({ xp: 105, dailyXp: { [day]: 15 } }), base)
    expect(m).toMatchObject({ xp: 125, dailyXp: { [day]: 35 } })
  })
  test('syncing again without studying changes nothing', () => {
    const s = state({ xp: 100, dailyXp: { [day]: 10 }, words: { 词: { last: 5, reps: 1 } } })
    const once = mergeState(s, s, base)
    expect(mergeState(once, once, once)).toEqual(once)
    expect(once.xp).toBe(100)
  })
  test('the newest review of a word wins, and no word is lost', () => {
    const m = mergeState(state({ words: { a: { last: 1 }, b: { last: 9 } } }), state({ words: { a: { last: 5 }, c: { last: 2 } } }), base)
    expect(m.words).toEqual({ a: { last: 5 }, b: { last: 9 }, c: { last: 2 } })
  })
  test('a note marked done in the cloud shows as done here, and a note written here is kept', () => {
    const old = { id: 'a', t: 1, u: 1, text: 'x', done: false }, mine = { id: 'b', t: 2, u: 2, text: 'y', done: false }
    const m = mergeState(state({ feedback: [{ ...old, done: true, u: 5 }] }), state({ feedback: [mine, old] }), base)
    expect(m.feedback.map(n => [n.id, n.done])).toEqual([['b', false], ['a', true]])
  })
  test('a deleted deck stays deleted', () => {
    const m = mergeState(state({ decks: [{ id: 'd' }], cards: { 'd:1': { last: 1 } } }), state({ deletedDecks: ['d'] }), base)
    expect(m.decks).toEqual([])
    expect(m.cards).toEqual({})
  })
  test('the streak is counted from the merged days', () => {
    const m = mergeState(state({ dailyXp: { '2026-01-13': 5, '2026-01-15': 5 } }), state({ dailyXp: { '2026-01-14': 5 } }), null)
    expect(m).toMatchObject({ streak: 3, lastDay: '2026-01-15' })
  })
  test('a new device takes the cloud settings; a device with no cloud copy keeps its own', () => {
    expect(mergeState(state({ track: 'food' }), state({ track: 'travel' }), null).track).toBe('food')
    const local = state({ xp: 3 })
    expect(mergeState(null, local, null)).toBe(local)
  })
})
