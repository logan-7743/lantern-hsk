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
  await expect(page.locator('.wm-eg')).toHaveCount(0) // no sentence in the course has this word
  await page.locator('.wm-node', { hasText: '经理' }).click()
  await expect(page.locator('.wm-eg').first()).toContainText('经理对我很满意。Jīnglǐ duì wǒ hěn mǎnyì.The manager is pleased with me.')
  await page.locator('.wm-node', { hasText: '心理' }).click()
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
  // Flash cards of the 17 that were missed: practice, so nothing is scheduled. Back closes them, not the map.
  await page.getByRole('button', { name: 'Flash cards: the 17 you missed' }).click()
  await expect(page.locator('.fc-count')).toHaveText('1 / 17')
  await page.locator('.fc-flip').click()
  await expect(page.locator('.fc-grade')).toHaveText([/Again/, /Got it/])
  await page.locator('.fc-grade.again').click()
  await expect(page.locator('.fc-count')).toHaveText('2 / 18') // it comes back at the end
  await page.goBack()
  await expect(page.locator('.fc')).toHaveCount(0)
  await expect(page.locator('.wm-result')).toBeVisible()
  expect(await page.evaluate(k => JSON.parse(localStorage.getItem(k)).words, KEY)).toEqual({})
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
  // Ten questions, and each miss comes back once. Every turn is an answer, then Continue.
  const end = page.locator('.rad-end'), option = page.locator('.rad-quiz .option').first(), next = page.getByRole('button', { name: 'Continue' })
  for (let n = 0; n < 20 && !(await end.count()); n++) {
    await option.click()
    await next.click()
    await expect(next).toHaveCount(0)
  }
  await expect(page.locator('.rad-end')).toContainText('of 10')
})

test('radicals: Back one works on the first one, and "I don’t know" is a miss with a flash card', async ({ page }) => {
  await open(page)
  await page.goto('/#/characters')
  await page.reload()
  await page.getByRole('button', { name: /Radicals/ }).click()
  await page.locator('.ch-card').first().click()
  await page.getByRole('button', { name: /^Next/ }).click()
  await page.getByRole('button', { name: 'Back one' }).click()
  await expect(page.locator('.ch-top')).toContainText('1 of 48')
  await page.locator('.rad-nav').getByRole('button', { name: 'All radicals' }).click()
  await expect(page.locator('.ch-grid .ch-card')).toHaveCount(48)
  await page.getByRole('button', { name: 'Quiz me' }).click()
  const idk = page.getByRole('button', { name: 'I don’t know' }), next = page.getByRole('button', { name: 'Continue' })
  for (let n = 0; n < 20; n++) {
    await idk.click()
    await expect(page.locator('.option.right')).toHaveCount(1)
    await expect(page.locator('.option.wrong')).toHaveCount(0)
    await expect(idk).toHaveCount(0)
    await next.click()
  }
  await expect(page.locator('.rad-end')).toContainText('0 of 10')
  const saved = await page.evaluate(k => Object.values(JSON.parse(localStorage.getItem(k)).radicals), KEY)
  expect(saved.map(r => [r.ok, r.reps])).toEqual(Array(10).fill([0, 1])) // the second look is not counted
  await page.getByRole('button', { name: 'Flash cards: the 10 you missed' }).click()
  await expect(page.locator('.fc-count')).toHaveText('1 / 10')
})

test('a story question can be answered with "I don’t know"', async ({ page }) => {
  await open(page)
  await page.goto('/#/stories')
  await page.reload()
  await page.locator('.story-card', { hasText: 'The Sock Thief' }).click()
  const next = page.locator('.lesson-foot .btn.primary'), idk = page.getByRole('button', { name: 'I don’t know' })
  await expect(async () => {
    if (!(await idk.count())) await next.click({ timeout: 500 })
    await expect(idk).toBeVisible({ timeout: 300 })
  }).toPass()
  await expect(next).toBeDisabled()
  await expect(async () => { // it scrolls to rest above the footer, not behind it
    const a = await idk.boundingBox(), foot = await page.locator('.lesson-foot').boundingBox()
    expect(a.y + a.height).toBeLessThanOrEqual(foot.y)
  }).toPass()
  await idk.click()
  await expect(page.locator('.option.right')).toHaveCount(1)
  await expect(page.locator('.option.wrong')).toHaveCount(0)
  await expect(next).toBeEnabled()
})

test('a theater question can be answered with "I don’t know"', async ({ page }) => {
  await open(page)
  await page.goto('/#/theater')
  await page.reload()
  await page.locator('button.th-card:not(.th-card-3d):not(.th-card-anime)').first().click()
  await page.locator('.th-card-over .btn').first().click()
  await page.locator('.th-skip').click()
  await page.getByRole('button', { name: 'I don’t know' }).click()
  await expect(page.locator('.option.right')).toHaveCount(1)
  await expect(page.locator('.option.wrong')).toHaveCount(0)
  await expect(page.locator('.th-qfoot .btn')).toBeEnabled()
})

test('feedback: a new note is listed as open beside the done ones', async ({ page }) => {
  await open(page, { ...USED, feedback: [{ id: 'a', t: 1, u: 2, text: 'An old idea', kind: 'idea', where: 'Learn', device: 'computer', done: true }] })
  await page.goto('/#/characters')
  await page.reload()
  const note = async () => { await tab(page, 'Characters'); await page.getByRole('button', { name: 'Leave a note' }).click() }
  await note()
  await page.locator('.fb-text').fill('More cats')
  await page.getByRole('button', { name: 'Send note' }).click()
  await note()
  await page.getByRole('button', { name: 'See your notes (1 open)' }).click()
  await expect(page.locator('.fb-note')).toHaveCount(2)
  await expect(page.locator('.fb-note').first()).toContainText('More cats')
  await expect(page.locator('.fb-status')).toHaveText(['Open', '✓ Done'])
  await page.getByRole('button', { name: 'Done (1)' }).click()
  await expect(page.locator('.fb-note')).toHaveText(/An old idea/)
})

// Draws a character on the pad the way a finger would, along the middle of each stroke in the character's own file.
async function draw(page, c) {
  const { medians } = await page.evaluate(u => fetch(u).then(r => r.json()), `/strokes/${c.codePointAt(0).toString(16)}.json`)
  const b = await page.locator('.wr-pad').boundingBox()
  const pad = b.width * 0.07, k = (b.width - 2 * pad) / 1024 // the drawing area is 1024 units, with its top at y = 900
  const at = ([x, y]) => [b.x + pad + x * k, b.y + pad + (900 - y) * k]
  for (const m of medians) {
    await page.mouse.move(...at(m[0]))
    await page.mouse.down()
    for (const pt of m.slice(1)) await page.mouse.move(...at(pt), { steps: 3 })
    await page.mouse.up()
  }
}
test('writing: trace, write from memory, and it is remembered', async ({ page }) => {
  await open(page)
  await page.goto('/#/characters')
  await page.reload()
  await page.getByRole('button', { name: /Writing/ }).click()
  await page.getByPlaceholder(/Find a character/).fill('理')
  await page.locator('.ch-card').first().click()
  const pad = page.locator('.wr-pad')
  await expect(pad).toHaveAttribute('data-phase', 'watch')
  await pad.click({ position: { x: 5, y: 5 } })
  await expect(pad).toHaveAttribute('data-phase', 'write')
  await draw(page, '理')
  await expect(page.locator('.rad-fb.ok')).toBeVisible()
  await page.getByRole('button', { name: 'Continue' }).click()
  await expect(page.locator('.wr h2')).toHaveText('Now from memory')
  await expect(page.locator('.wr-word')).toContainText('＿')
  await expect(pad).toHaveAttribute('data-phase', 'write')
  await draw(page, '理')
  await expect(page.locator('.rad-fb.ok')).toContainText('理')
  await page.getByRole('button', { name: 'Continue' }).click()
  await expect(page.locator('.wr-end')).toContainText('1 of 1')
  expect(await page.evaluate(k => JSON.parse(localStorage.getItem(k)).writing['理'].ok, KEY)).toBe(1)
  await page.goBack()
  await expect(page.locator('.wr-grid')).toBeVisible()
  expect(await page.evaluate(() => document.documentElement.scrollWidth - innerWidth)).toBeLessThanOrEqual(0)
})
test('writing: "I don’t know" shows the strokes and brings the character back', async ({ page }) => {
  await open(page, { ...USED, writing: { 心: { ok: 1, reps: 1, last: 1, due: 1 } } })
  await page.goto('/#/characters')
  await page.reload()
  await page.getByRole('button', { name: /Writing/ }).click()
  await page.getByRole('button', { name: 'Practice 5' }).click()
  await page.getByRole('button', { name: 'I don’t know' }).click()
  await expect(page.locator('.rad-fb.bad')).toBeVisible()
  await expect(page.locator('.ch-top')).toContainText('of 11')
})
test('writing: strokes that will not load can be skipped', async ({ page }) => {
  await page.route('**/strokes/*.json', r => r.fulfill({ status: 404, body: '' }))
  await open(page)
  await page.goto('/#/characters')
  await page.reload()
  await page.getByRole('button', { name: /Writing/ }).click()
  await page.locator('.ch-card').first().click()
  await page.getByRole('button', { name: 'Skip it' }).click()
  await expect(page.locator('.wr-end')).toContainText('could not be loaded')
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

// Every graded answer goes into one record, and Insights reads it back.
const log = page => page.evaluate(k => JSON.parse(localStorage.getItem(k)).answers?.log || [], KEY)
test('answers from different screens land in one record, with what was picked instead', async ({ page }) => {
  await open(page)
  await page.goto('/#/stories')
  await page.reload()
  await page.locator('.story-card', { hasText: 'The Sock Thief' }).click()
  const next = page.locator('.lesson-foot .btn.primary'), idk = page.getByRole('button', { name: 'I don’t know' })
  await expect(async () => {
    if (!(await idk.count())) await next.click({ timeout: 500 })
    await expect(idk).toBeVisible({ timeout: 300 })
  }).toPass()
  await idk.click()
  await expect.poll(async () => (await log(page)).map(e => [e.s, e.k, e.o])).toEqual([['story', 'read', 2]])
  await page.goto('/#/characters')
  await page.reload()
  await page.getByRole('button', { name: /Radicals/ }).click()
  await page.getByRole('button', { name: 'Quiz me' }).click()
  const option = page.locator('.rad-quiz .option')
  for (let n = 0; n < 3; n++) {
    const text = (await option.first().innerText()).replace(/\s+/g, ' ').trim()
    await option.first().click()
    await expect.poll(async () => (await log(page)).length).toBe(2 + n)
    const e = (await log(page)).at(-1), wrong = await page.locator('.option.wrong').count()
    expect([e.s, e.o]).toEqual(['radical', wrong ? 0 : 1])
    if (wrong) for (const part of text.split(' ')) expect(e.c).toContain(part) // the record also has the half the option hides
    await page.getByRole('button', { name: 'Continue' }).click()
  }
})
test('a lesson question missed once is one miss, and Insights lists it', async ({ page }) => {
  await open(page, { ...USED, mode: 'vocab' })
  await page.locator('.hero .btn.white').click()
  const next = page.locator('.lesson-foot .btn.primary'), idk = page.getByRole('button', { name: 'I don’t know' })
  await expect(async () => {
    if (!(await idk.count())) await next.click({ timeout: 500 })
    await expect(idk).toBeVisible({ timeout: 300 })
  }).toPass()
  await idk.click()
  await expect.poll(async () => (await log(page)).length).toBe(1)
  const [e] = await log(page)
  expect(e).toMatchObject({ s: 'lesson', o: 2 })
  await page.goto('/#/insights')
  await page.reload()
  await expect(page.locator('.mis-list li')).toHaveCount(1)
  await expect(page.locator('.mis-list li')).toContainText(e.q)
  await expect(page.locator('.mis')).toContainText('Not enough answers yet')
})
const ANSWERS = { since: 0, log: [], sum: { aaaaaa: {
  q: { 'lesson|菜单': [2, 3, 1, 1, { 服务员: 2, 点菜: 1 }], 'radical|氵': [0, 1, 0, 2, { '冰 ice': 1 }, '三点水 water'] },
  b: { 'lesson|recog|3': [30, 6, 4], 'radical|radical|0': [1, 1, 0] },
} } }
test('Insights: mix-ups, filter by source, and practising the missed words', async ({ page }) => {
  await open(page, { ...USED, answers: ANSWERS })
  await page.goto('/#/insights')
  await page.reload()
  const list = page.locator('.mis-list li')
  await expect(list).toHaveCount(2)
  await expect(list.first()).toContainText('You answered 服务员 ×2')
  await expect(page.locator('.mis-rate', { hasText: 'Recognition' })).toContainText('75%')
  await page.locator('.mis .chip', { hasText: 'Radicals' }).click()
  await expect(list).toHaveCount(1)
  await expect(list).toContainText('三点水 water')
  await page.locator('.mis .chip', { hasText: 'Everything' }).click()
  await page.getByRole('button', { name: 'Practise this word' }).click()
  await expect(page.locator('.lesson')).toContainText('Words you got wrong')
  expect(await page.evaluate(() => document.documentElement.scrollWidth - innerWidth)).toBeLessThanOrEqual(0)
})
