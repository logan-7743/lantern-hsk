import { expect, test } from 'vitest'
import { shouldReload } from '../../src/lib/load'

const storage = () => { const m = {}; return { getItem: k => m[k] ?? null, setItem: (k, v) => { m[k] = v } } }
const T = 1_800_000_000_000

test('a missing screen reloads the page once, and again only after a while', () => {
  const s = storage()
  expect(shouldReload(s, T)).toBe(true)
  expect(shouldReload(s, T + 5_000)).toBe(false)
  expect(shouldReload(s, T + 3_600_000)).toBe(true)
})
test('no reload when offline or when storage is blocked', () => {
  expect(shouldReload(storage(), T, false)).toBe(false)
  expect(shouldReload(undefined, T)).toBe(false)
})
