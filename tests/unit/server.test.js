import { beforeEach, describe, expect, test, vi } from 'vitest'

// A stand-in for the database: it adds up what would be written to ai_usage. No test touches a real one.
const db = vi.hoisted(() => ({ rows: {}, fresh: false }))
vi.mock('@neondatabase/serverless', () => ({
  neon: () => async (parts, ...v) => {
    const q = parts.join('?')
    if (q.includes('insert into ai_usage (user_id')) { db.rows[v[0]] = Math.max(0, (db.rows[v[0]] || 0) + v[2]); return [] }
    if (q.includes('from ai_usage where month')) {
      const me = v[1]
      return [{ fresh: db.fresh, mine: db.rows[me] || 0, others: Object.entries(db.rows).reduce((n, [k, x]) => n + (k === 'me' ? 0 : x), 0) }]
    }
    return []
  },
}))

const { makeToken, verifySession, verifyToken, readCookie, MAX_AGE } = await import('../../api/_session.js')
const { crossSite } = await import('../../api/_lib.js')
const { reserve, settle, settleFailed } = await import('../../api/_budget.js')
const { default: middleware, captionsAllowed } = await import('../../middleware.js')

const SECRET = 'test-only-secret', MODEL = 'google/gemini-2.5-flash'

describe('sign-in tokens', () => {
  test('a token gives back its account', async () => expect(await verifyToken(await makeToken('abc', SECRET), SECRET)).toBe('abc'))
  test('changed, foreign, expired and missing tokens are refused', async () => {
    const t = await makeToken('abc', SECRET)
    expect(await verifySession(t.replace('abc', 'me'), SECRET)).toBe(null)
    expect(await verifySession(t, 'other-secret')).toBe(null)
    expect(await verifySession(await makeToken('abc', SECRET, Date.now() - (MAX_AGE + 60) * 1000), SECRET)).toBe(null)
    expect(await verifySession(null, SECRET)).toBe(null)
    expect(await verifySession(t, '')).toBe(null)
  })
  test('the cookie is found among others', () => {
    expect(readCookie('a=1; lantern_session=xyz; b=2')).toBe('xyz')
    expect(readCookie('not_lantern_session=xyz')).toBe(null)
  })
})

describe('who gets in', () => {
  const go = async (path, id) => {
    vi.stubEnv('SESSION_SECRET', SECRET)
    return middleware(new Request('https://example.test' + path, { headers: id ? { cookie: `lantern_session=${await makeToken(id, SECRET)}` } : {} }))
  }
  test('visitors get the public page, the sign-in page, or a refusal', async () => {
    expect((await go('/')).headers.get('x-middleware-rewrite')).toContain('/welcome.html')
    expect((await go('/assets/app.js')).status).toBe(302)
    expect((await go('/api/state')).status).toBe(401)
  })
  test('private caption files are for the owner only', async () => {
    expect((await go('/subs/someVideo.json', 'abc')).status).toBe(404)
    expect(await go('/subs/someVideo.json', 'me')).toBeUndefined()
    expect(await go('/subs/index.json', 'abc')).toBeUndefined()
    for (const p of ['/%73ubs/x.json', '/subs/x.json/', '/%2573ubs/x.json', '/SUBS/x.json']) expect(captionsAllowed(p), p).toBe(false)
  })
  test('requests sent by another website are spotted', () => {
    const req = h => ({ headers: { host: 'lantern.test', ...h } })
    expect(crossSite(req({ origin: 'https://evil.test' }))).toBe(true)
    expect(crossSite(req({ origin: 'https://lantern.test' }))).toBe(false)
    expect(crossSite(req({ origin: 'null' }))).toBe(true)
    expect(crossSite(req({}))).toBe(false)
  })
})

describe('AI spending caps', () => {
  beforeEach(() => {
    db.rows = {}; db.fresh = false
    for (const k of ['AI_CAP_USER', 'AI_CAP_NEW', 'AI_CAP_ALL', 'AI_CAP_OWNER', 'AI_PRICE']) vi.stubEnv(k, '')
  })
  const ask = id => reserve(id, MODEL, 1000, 500)

  test('a call is charged what it cost, not what was set aside', async () => {
    const { hold } = await ask('abc')
    expect(db.rows.abc).toBe(hold.micro)
    await settle(hold, { inputTokens: 1000, outputTokens: 100 })
    expect(db.rows.abc).toBe(550) // 1000 × $0.30/M + 100 × $2.50/M, in millionths of a dollar
  })
  test('each account stops at $2, a new one at $0.25', async () => {
    db.rows.abc = 2e6
    expect((await ask('abc')).over).toMatch(/allowance/)
    expect(db.rows.abc).toBe(2e6) // a refused call costs nothing
    db.rows.abc = 0.25e6
    expect((await ask('abc')).hold).toBeTruthy()
    db.rows.abc = 0.25e6; db.fresh = true
    expect((await ask('abc')).over).toMatch(/first day/)
  })
  test('everyone together stops at $10, but not the owner', async () => {
    Object.assign(db.rows, { a: 5e6, b: 5e6 })
    expect((await ask('c')).over).toMatch(/budget/)
    expect((await ask('me')).hold).toBeTruthy()
  })
  test('a call the provider turned away is free', async () => {
    const { hold } = await ask('abc')
    await settleFailed(hold, { statusCode: 429 })
    expect(db.rows.abc).toBe(0)
  })
})
