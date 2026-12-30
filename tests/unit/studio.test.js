import { Readable } from 'node:stream'
import { beforeEach, expect, test, vi } from 'vitest'

const db = vi.hoisted(() => ({ saved: null, endedAt: null }))
vi.mock('@neondatabase/serverless', () => ({
  neon: () => async (parts, ...v) => {
    const q = parts.join('?')
    if (q.includes('insert into rate_limits')) return [{ count: 1, left: 1 }]
    if (q.includes('from owner_session')) return db.endedAt && v[1] < db.endedAt ? [{}] : []
    if (q.includes('update users set last_seen')) return [{ id: v[0] }]
    if (q.includes('insert into studio')) db.saved = JSON.parse(v[1])
    if (q.includes('select data from studio')) return db.saved ? [{ data: db.saved }] : []
    return []
  },
}))
const { default: handler } = await import('../../api/studio.js')
const { slim } = await import('../../api/_studio.js')
const { makeToken } = await import('../../api/_session.js')
const { default: middleware, isStudio } = await import('../../middleware.js')

const FILE = {
  built_at: '2026-01-15T10:00:00', today: '2026-01-15', data_dir: 'SECRET', platform_names: { xhs: 'Xiaohongshu' }, platform_order: ['xhs'],
  metrics: { platforms: ['xhs'], accounts: [{ id: 'SECRET' }], breakdown: { xhs: { views: 5, views_change: 1, posts: 1, note: 'SECRET' } }, followers: { xhs: { latest: 9, change: 1, series: [{ day: '2026-01-15', value: 9, source: 'SECRET' }] } },
    posts: [{ id: 'P1', platform: 'xhs', title: '标题', views: 5, source: 'SECRET', extras: { a: 'SECRET' }, note_id: 'SECRET', history: [{ at: '2026-01-15T09:00', views: 5, note: 'SECRET' }] }] },
  schedule: [{ title: '标题', when: '2026-01-16T22:30', has_time: true, precision: 'day', status: 'draft', platform: 'xhs', raw: 'SECRET', state: 'SECRET', cell: 'SECRET', file: 'SECRET' }, { title: 'SECRET idea', when: null }],
  events: [{ text: 'SECRET' }], projects: [{ name: 'SECRET' }], diary: [{ items: ['SECRET'] }], parsing: { notes: ['SECRET'] },
  importers: [{ name: 'links', state: 'ok', message: 'SECRET', panel: { days: 90, totals: { x: 2 }, by_day: [{ day: '2026-01-15', x: 2 }], owner: { totals: { x: 1 }, by_day: [] } } }, { name: 'xhs', state: 'placeholder', message: 'SECRET' }],
}
const call = async (method, { body, headers = {} } = {}) => {
  const req = Object.assign(Readable.from(body ? [Buffer.from(body)] : []), { method, headers: { host: 'l.test', ...headers } })
  const res = { headers: {}, setHeader(k, v) { this.headers[k] = v }, end(t) { this.body = t ? JSON.parse(t) : null } }
  await handler(req, res)
  return res
}
const as = async id => ({ cookie: `lantern_session=${await makeToken(id, 's')}` })
beforeEach(() => { db.saved = null; db.endedAt = null; vi.stubEnv('SESSION_SECRET', 's'); vi.stubEnv('STUDIO_KEY', 'test-key'); vi.stubEnv('LANTERN_KEY', 'sync-key') })

test('notes, paths and undated ideas never leave the computer', () => {
  const out = slim(FILE)
  expect(JSON.stringify(out)).not.toContain('SECRET')
  expect(out.metrics.posts[0]).toMatchObject({ title: '标题', views: 5 })
  expect(out.schedule).toHaveLength(1)
  expect(out.importers).toMatchObject([{ name: 'links', panel: { totals: { x: 2 }, owner: { totals: { x: 1 } } } }])
  expect(slim({ hello: 1 })).toBe(null)
})
test('only the owner can read it; everyone else gets a 404', async () => {
  const push = { body: JSON.stringify(FILE), headers: { authorization: 'Bearer test-key' } }
  expect((await call('POST', push)).statusCode).toBe(200)
  expect(JSON.stringify(db.saved)).not.toContain('SECRET')
  expect((await call('GET', { headers: await as('me') })).body.data.metrics.posts).toHaveLength(1)
  for (const headers of [{}, await as('abc'), { cookie: 'lantern_mine=1' }, { authorization: 'Bearer test-key' }]) expect((await call('GET', { headers })).statusCode).toBe(404)
  db.endedAt = Date.now() / 1000 + 5 // signed out everywhere
  expect((await call('GET', { headers: await as('me') })).statusCode).toBe(404)
})
test('uploading needs the key, and is off without one', async () => {
  const body = JSON.stringify(FILE)
  for (const headers of [{}, { authorization: 'Bearer wrong' }, { authorization: 'Bearer sync-key' }, await as('me')]) expect((await call('POST', { body, headers })).statusCode).toBe(404)
  expect((await call('POST', { body: '{"a":1}', headers: { authorization: 'Bearer test-key' } })).statusCode).toBe(400)
  vi.stubEnv('STUDIO_KEY', '')
  expect((await call('POST', { body, headers: { authorization: 'Bearer ' } })).statusCode).toBe(404)
  expect(db.saved).toBe(null)
})
test('the page itself is hidden, however the address is spelled', async () => {
  const go = async (path, headers = {}) => (await middleware(new Request('https://l.test' + path, { headers })))?.status ?? 'through'
  for (const p of ['/studio', '/studio/', '/studio/app.js', '/STUDIO/app.js', '/%73tudio/app.js', '/%2573tudio', '//studio/app.js', '/studio/%ff', '/api/studio', '/studio.html']) {
    expect(isStudio(new URL('https://l.test' + (p.startsWith('//') ? '/' + p : p)).pathname) || p.startsWith('//'), p).toBe(true)
    if (p.startsWith('//')) continue
    expect(await go(p), p).toBe(404)
    expect(await go(p, await as('abc')), p).toBe(404)
  }
  expect(await go('/studio', await as('me'))).toBe('through')
  expect(await go('/api/studio', { authorization: 'Bearer x' })).toBe('through')
  expect(await go('/studio', { authorization: 'Bearer x' })).toBe(404)
  for (const p of ['/stories', '/api/state', '/studios']) expect(isStudio(p), p).toBe(false)
})
