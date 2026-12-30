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
  for (const v of ['review', 'placement', 'stories', 'chat', 'theater', 'watch', 'words', 'characters', 'insights', 'progress', 'feedback', 'settings']) {
    await page.goto('/#/' + v)
    await page.reload()
    await expect(page.locator('main h1, main h2').first(), v).toBeVisible()
    expect(page.url()).toContain('#/' + v)
  }
})

test('a story: any word opens its meaning, and a name says it is a name', async ({ page }) => {
  await open(page)
  await page.goto('/#/stories')
  await page.reload()
  await page.locator('.story-card', { hasText: 'The Sock Thief' }).click()
  await page.locator('.zw', { hasText: '小王' }).first().tap()
  await expect(page.locator('.zl-pop')).toContainText('a person’s name (Xiao Wang)')
  await page.keyboard.press('Escape')
  await page.locator('.zw', { hasText: '袜子' }).first().tap()
  await expect(page.locator('.zl-pop')).toContainText('sock')
})

test('after an answer, the audio can still be replayed', async ({ page }) => {
  await open(page, { ...USED, mode: 'listening' })
  await page.locator('.hero .btn.white').click()
  const next = page.locator('.lesson-foot .btn.primary'), options = page.locator('.option')
  await expect(async () => {
    if (!(await options.count())) await next.click({ timeout: 500 })
    await expect(options.first()).toBeVisible({ timeout: 300 })
  }).toPass()
  await options.first().click()
  await next.click()
  await expect(page.locator('.lesson-foot').getByRole('button', { name: 'Play again' })).toBeVisible()
  await expect(page.locator('.lesson-foot').getByRole('button', { name: 'Play slowly' })).toBeVisible()
})

test('word map: study a word, hop to another map, then name some', async ({ page }) => {
  await open(page)
  await page.goto('/#/characters')
  await page.reload()
  await page.locator('.ch-card', { hasText: '理' }).first().click()
  await page.locator('.wm-node', { hasText: '心理' }).click()
  await expect(page.locator('.wm-dock')).toContainText('psychology')
  await page.locator('.wm-dock').getByRole('button', { name: '心 map' }).click()
  await expect(page.locator('.wm-hub')).toContainText('心')
  await page.goBack()
  await expect(page.locator('.ch-grid')).toBeVisible()
  await page.locator('.ch-card', { hasText: '理' }).first().click()
  await page.getByRole('button', { name: 'Test', exact: true }).click()
  await page.locator('#wm-in').fill('理由')
  await page.locator('#wm-in').press('Enter')
  await expect(page.locator('.wm-node.got')).toContainText('reason')
  await page.getByRole('button', { name: 'I’m done' }).click()
  await expect(page.locator('.wm-result')).toContainText('1 of 18')
  await page.goBack()
  await expect(page.locator('.ch-card', { hasText: '理' }).first()).toContainText('Best 1 of 18')
  expect(await page.evaluate(() => document.documentElement.scrollWidth - innerWidth)).toBeLessThanOrEqual(0)
})

test('radicals: a full quiz ends with a score', async ({ page }) => {
  await open(page)
  await page.goto('/#/characters')
  await page.reload()
  await page.getByRole('button', { name: /Radicals/ }).click()
  await page.getByRole('button', { name: 'Quiz me' }).click()
  await expect(async () => {
    if (await page.locator('.rad-end').count()) return
    await page.locator('.rad-quiz .option').first().click({ timeout: 500 })
    await page.getByRole('button', { name: 'Continue' }).click({ timeout: 500 })
    expect(await page.locator('.rad-end').count()).toBe(1)
  }).toPass({ intervals: [50] })
  await expect(page.locator('.rad-end')).toContainText('of 10')
})

test('the public home page links to signing up and the lessons', async ({ page }) => {
  await page.goto('/welcome.html')
  await expect(page.getByRole('heading', { level: 1 })).toBeVisible()
  await expect(page.getByRole('link', { name: 'Start free' }).first()).toHaveAttribute('href', /login\.html/)
})

test('the home page demo: a tap or an arrow key changes the reply and its grade', async ({ page }) => {
  await page.goto('/welcome.html')
  const grade = page.locator('.demo .grade:visible'), tone = grade.locator('li', { hasText: 'Tone' }).locator('b')
  await expect(grade).toHaveCount(1)
  await expect(tone).toHaveText('28')
  await page.locator('.ways label:visible', { hasText: 'Polite' }).click()
  await expect(grade).toHaveCount(1)
  await expect(tone).toHaveText('96')
  await page.locator('.who label', { hasText: 'Friend' }).click()
  await expect(tone).toHaveText('34')
  await page.getByRole('radio', { name: /Stiff/ }).press('ArrowRight')
  await expect(tone).toHaveText('96')
  expect(await page.evaluate(() => document.documentElement.scrollWidth - innerWidth)).toBeLessThanOrEqual(0)
})

// The slideshow beside the headline. Playwright's clock cannot speed up animations, so these set the time on the progress line itself.
const skipAhead = page => page.evaluate(() => document.querySelector('.tabs [aria-selected="true"] i').getAnimations()[0]?.finish())
const active = page => page.locator('.panel.on')

test('the home page slideshow moves on by itself, and the tabs switch panels', async ({ page }) => {
  await page.goto('/welcome.html')
  await expect(active(page)).toHaveId('show-text')
  await skipAhead(page)
  await expect(active(page)).toHaveId('show-watch')
  for (const name of ['Review', 'Listen', 'Watch', 'Text']) {
    await page.getByRole('tab', { name }).click()
    await expect(active(page)).toHaveId('show-' + name.toLowerCase())
    await expect(page.getByRole('tab', { name })).toHaveAttribute('aria-selected', 'true')
    expect(await page.locator('.panel:not(.on)').evaluateAll(all => all.every(p => p.inert))).toBe(true)
    await expect(page.getByRole('tabpanel')).toHaveCount(1)
  }
  await page.getByRole('tab', { name: 'Text' }).press('ArrowLeft')
  await expect(page.getByRole('tab', { name: 'Review' })).toBeFocused()
  await expect(active(page)).toHaveId('show-review')
})

test('trying the chat stops the slideshow for good; play starts it again', async ({ page }) => {
  await page.goto('/welcome.html')
  await expect(page.locator('.show')).toHaveClass(/auto/)
  await page.locator('.ways label:visible', { hasText: 'Polite' }).tap()
  await expect(page.locator('.show')).not.toHaveClass(/auto/)
  await skipAhead(page)
  await page.waitForTimeout(900)
  await expect(active(page)).toHaveId('show-text')
  await page.getByRole('button', { name: 'Play the slideshow' }).tap()
  await expect(active(page)).toHaveId('show-watch')
  await page.getByRole('button', { name: 'Pause the slideshow' }).tap()
  expect(await page.evaluate(() => document.querySelector('.tabs [aria-selected="true"] i').getAnimations()[0].playState)).toBe('paused')
})

test('with reduced motion the slideshow stays put and the tabs still work', async ({ page }) => {
  await page.emulateMedia({ reducedMotion: 'reduce' })
  await page.goto('/welcome.html')
  await expect(page.locator('.show')).toHaveClass(/js/)
  await expect(page.locator('.show')).not.toHaveClass(/auto/)
  expect(await page.evaluate(() => document.getAnimations().length)).toBe(0)
  await page.getByRole('tab', { name: 'Listen' }).click()
  await expect(active(page)).toHaveId('show-listen')
  await expect(page.locator('#show-listen .fb')).toBeVisible()
  expect(await page.evaluate(() => document.getAnimations().length)).toBe(0)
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
