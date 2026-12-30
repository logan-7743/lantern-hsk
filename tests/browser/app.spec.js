import { expect, test } from '@playwright/test'

// A few journeys through the built app on a phone-sized screen. The server is never contacted: /api is answered here.
const KEY = 'lantern-hsk-v2'
const USED = { welcome: { pick: 'x' }, track: 'food', settings: { autoplay: false, theme: 'light' } }
const GRADE = {
  overall: 80, summary: 'ok', goals: [], corrections: [], highlights: [],
  scores: Object.fromEntries(['task', 'vocab', 'grammar', 'register'].map(k => [k, { score: 80, note: 'x' }])),
}

let errors = []
test.beforeEach(async ({ page }) => {
  errors = []
  page.on('pageerror', e => errors.push(e.message))
  await page.route('**/api/**', r => {
    if (!r.request().url().endsWith('/api/chat')) return r.fulfill({ status: 401, json: {} })
    return r.fulfill({ json: r.request().postDataJSON().action === 'grade' ? GRADE : { reply: '好', en: 'ok', done: true } })
  })
})
test.afterEach(() => expect(errors).toEqual([]))

async function open(page, state = USED) {
  await page.addInitScript(([k, s]) => { if (s && !localStorage.getItem(k)) localStorage.setItem(k, JSON.stringify(s)) }, [KEY, state])
  await page.goto('/')
}
const tab = (page, name) => page.locator('.m-tabs button', { hasText: name }).click()

test('a new learner texts, gets graded and lands in an HSK 3 lesson', async ({ page }) => {
  await open(page, null)
  await page.locator('.welcome-pick').first().click()
  await page.locator('.chat-starters button').first().click()
  await page.locator('.chat-send').click()
  await expect(page.locator('.chat-tool.grade.ready')).toBeVisible()
  await page.goBack()
  await expect(page.locator('.leave')).toBeVisible()
  await page.locator('.leave .primary').click()
  await page.locator('.chat-tool.grade').click()
  await page.locator('.chat-next .btn.primary').click()
  await expect(page.locator('.lesson')).toContainText('At the Restaurant')
})

test('a lesson: rate after answering, and leaving midway asks first', async ({ page }) => {
  await open(page)
  await page.locator('.hero .btn.white').click()
  const next = page.locator('.lesson-foot .btn.primary'), options = page.locator('.option')
  await expect(page.locator('.lesson')).toBeVisible()
  await expect(async () => {
    if (!(await options.count())) await next.click({ timeout: 500 })
    await expect(options.first()).toBeVisible({ timeout: 300 })
  }).toPass()
  await expect(page.locator('.rate')).toHaveCount(0)
  await options.first().click()
  await next.click()
  await expect(page.locator('.rate')).toBeVisible()
  await page.goBack()
  await expect(page.locator('.leave')).toBeVisible()
  await page.locator('.leave .soft').click()
  await expect(page.locator('.home')).toBeVisible()
})

test('tabs, refresh and Back', async ({ page }) => {
  await open(page)
  await tab(page, 'Texting')
  await expect(page.locator('.chat-grid').first()).toBeVisible()
  await tab(page, 'Watch')
  await expect(page.locator('.watch')).toBeVisible()
  await page.reload()
  await expect(page.locator('.watch')).toBeVisible()
  await page.goBack()
  await expect(page.locator('.chat-grid').first()).toBeVisible()
  await page.goBack()
  await expect(page.locator('.home')).toBeVisible()
})

test('every screen opens', async ({ page }) => {
  await open(page)
  for (const v of ['review', 'placement', 'stories', 'chat', 'theater', 'watch', 'words', 'insights', 'progress', 'feedback', 'settings']) {
    await page.goto('/#/' + v)
    await page.reload()
    await expect(page.locator('main h1, main h2').first(), v).toBeVisible()
    expect(page.url()).toContain('#/' + v)
  }
})

test('the public home page links to signing up and the lessons', async ({ page }) => {
  await page.goto('/welcome.html')
  await expect(page.getByRole('heading', { level: 1 })).toBeVisible()
  await expect(page.getByRole('link', { name: 'Start free' }).first()).toHaveAttribute('href', /login\.html/)
})

test('the links page counts a visit and a tap', async ({ page }) => {
  const sent = []
  page.on('request', r => r.url().endsWith('/api/links') && sent.push(r.postData()))
  await page.route('https://github.com/**', r => r.fulfill({ body: 'ok' }))
  await page.goto('/logan/')
  await expect(page.getByRole('heading', { level: 1 })).toHaveText('安守仁Logan')
  await page.getByRole('link', { name: /GitHub/ }).click()
  await page.waitForURL('https://github.com/logan-7743')
  expect(sent).toEqual(['{"to":"visit"}', '{"to":"github"}'])
})
