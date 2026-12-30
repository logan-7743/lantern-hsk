import { readFileSync } from 'node:fs'
import { Readable } from 'node:stream'
import { beforeEach, expect, test, vi } from 'vitest'

const db = vi.hoisted(() => ({ taps: {} }))
vi.mock('@neondatabase/serverless', () => ({
  neon: () => async (parts, ...v) => {
    const q = parts.join('?')
    if (q.includes('insert into rate_limits')) return [{ count: 1, left: 1 }]
    if (q.includes('insert into link_taps')) db.taps[v[0]] = (db.taps[v[0]] || 0) + 1
    if (q.includes('from link_taps')) return Object.entries(db.taps).map(([name, taps]) => ({ name, day: '2026-01-15', taps }))
    return []
  },
}))
const { default: handler, NAMES } = await import('../../api/links.js')
const { config } = await import('../../middleware.js')

const call = async (method, { body, headers = {} } = {}) => {
  const req = Object.assign(Readable.from(body ? [Buffer.from(body)] : []), { method, headers: { host: 'l.test', ...headers } })
  const res = { setHeader() {}, end(t) { this.body = t ? JSON.parse(t) : null } }
  await handler(req, res)
  return res
}
beforeEach(() => { db.taps = {}; vi.stubEnv('LINKS_KEY', 'test-key') })

test('a tap is counted; unknown names, bad bodies and other websites are not', async () => {
  expect((await call('POST', { body: '{"to":"github"}' })).statusCode).toBe(204)
  expect((await call('POST', { body: '{"to":"evil"}' })).statusCode).toBe(400)
  expect((await call('POST', { body: 'nonsense' })).statusCode).toBe(400)
  expect((await call('POST', { body: '{"to":"x"}', headers: { origin: 'https://evil.test' } })).statusCode).toBe(403)
  expect(db.taps).toEqual({ github: 1 })
})
test('counts are only readable with the key, and never when no key is set', async () => {
  db.taps = { github: 3 }
  expect((await call('GET')).statusCode).toBe(401)
  expect((await call('GET', { headers: { authorization: 'Bearer wrong' } })).statusCode).toBe(401)
  expect((await call('GET', { headers: { authorization: 'Bearer test-key' } })).body.totals).toMatchObject({ github: 3, youtube: 0 })
  vi.stubEnv('LINKS_KEY', '')
  expect((await call('GET', { headers: { authorization: 'Bearer ' } })).statusCode).toBe(401)
})
test('every link on the page has a counter', () => {
  const used = [...readFileSync('public/logan/index.html', 'utf8').matchAll(/<a [^>]*data-to="(\w+)"/g)].map(m => m[1])
  expect(used.length).toBeGreaterThan(5)
  expect(used.filter(n => !NAMES.includes(n))).toEqual([])
})
test('the page is open to everyone without opening anything else', () => {
  const guarded = p => new RegExp('^' + config.matcher[0] + '$').test(p)
  for (const p of ['/logan', '/logan/', '/logan/avatar.jpg', '/api/links']) expect(guarded(p), p).toBe(false)
  for (const p of ['/', '/logan-private', '/api/state', '/api/linksx', '/subs/x.json', '/assets/a.js']) expect(guarded(p), p).toBe(true)
})
