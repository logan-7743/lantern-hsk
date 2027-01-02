import { readFile } from 'node:fs/promises'
import { expect, test } from '@playwright/test'
import STARTER from '../../public/game/src/starter.js'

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
  for (const v of ['review', 'placement', 'stories', 'chat', 'theater', 'watch', 'words', 'grammar', 'characters', 'insights', 'progress', 'feedback', 'settings']) {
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

// "What did they say?" with a stand-in for YouTube's player and made-up subtitles: nothing is loaded from the internet.
// The stand-in keeps a clock: play and seek move it, and the quiz must stop it at the end of each line.
const FAKE_YT = `window.__yt = { log: [], bad: [] }
window.YT = { Player: class {
  constructor(el, o) { this.e = o.events; const f = document.createElement('iframe'); el.replaceWith(f); this.t = 0; this.s = -1; this.rate = 1; window.__yt.p = this
    setInterval(() => { if (this.s === 1) this.t += 0.25 * this.rate }, 25); setTimeout(() => this.e.onReady(), 20) }
  loadVideoById({ videoId, startSeconds }) { window.__yt.log.push('load ' + videoId); this.s = -1
    if (window.__yt.bad.includes(videoId)) return void setTimeout(() => this.e.onError({ data: 150 }), 20)
    if (window.__yt.block) { window.__yt.block = false; this.late = startSeconds; return }
    this.t = startSeconds; this.s = 1 }
  seekTo(t) { this.t = t } playVideo() { this.s = 1 } pauseVideo() { if (this.s === 1) window.__yt.log.push('stop ' + this.t.toFixed(1)); this.s = 2 }
  getCurrentTime() { return this.t } getPlayerState() { return this.s } setPlaybackRate(r) { this.rate = r; window.__yt.log.push('rate ' + r) } unloadModule() {} destroy() { this.s = 0 }
} }
window.onYouTubeIframeAPIReady()`
const LINES = ['今天的天气真不错', '我想点一杯热咖啡', '你把菜单给服务员', '他每天坐地铁上班', '这家饭馆人特别多', '周末我们去爬山吧', '老师让大家安静点', '妈妈买了很多水果']
async function clips(page, { state = USED, files = true, yt = true, ids } = {}) {
  await page.route(/youtube(-nocookie)?\.com|ytimg\.com/, r => (yt && r.request().url().includes('iframe_api') ? r.fulfill({ contentType: 'text/javascript', body: FAKE_YT }) : r.abort()))
  const all = ids || ['n_jQGRymHCw', 'fW5yXno_4Hw', 'CCN3jeueHQ4']
  await page.route('**/subs/**', r => {
    const id = r.request().url().match(/subs\/(.+)\.json/)[1]
    if (!files || (id !== 'index' && !all.includes(id))) return r.fulfill({ status: 404, body: '' })
    if (id === 'index') return r.fulfill({ json: { ids: all } })
    const n = all.indexOf(id)
    return r.fulfill({ json: { id, cues: LINES.map((zh, k) => ({ start: 10 + k * 5, end: 13 + k * 5, zh: zh + '一二三'[n], en: `Line ${n}-${k}.`, tokens: [{ t: zh, p: 'pinyin', e: 'x', hsk: 3 }, { t: '一二三'[n], p: 'y', e: 'n', hsk: 1 }] })) } })
  })
  await open(page, state)
  await page.goto('/#/watch')
  await page.reload()
  await page.getByRole('button', { name: /What did they say/ }).click()
}
const asked = page => page.evaluate(() => { const p = window.__yt.p, k = Math.round((p.t - 13) / 5); return k })
const check = page => page.getByRole('button', { name: 'Check' }), more = page => page.getByRole('button', { name: 'Continue' })

test('clips: a line plays and stops, the picture stays hidden until the answer, and a miss comes back', async ({ page }) => {
  await clips(page)
  await page.getByRole('button', { name: '▶ Start' }).click()
  const cover = page.locator('.clipq-cover'), options = page.locator('.clipq .option')
  await expect(cover).toContainText('What did they say?')
  await expect(options).toHaveCount(4)
  const k = await asked(page), stop = await page.evaluate(() => +window.__yt.log.at(-1).split(' ')[1])
  expect(stop).toBeGreaterThanOrEqual(13 + k * 5) // the whole line was heard
  expect(stop).toBeLessThan(15 + k * 5) // and none of the next one
  await expect(page.locator('.clipq')).not.toContainText(`-${k}.`) // its English is not shown yet
  await page.getByRole('button', { name: 'Slower' }).click()
  await expect.poll(() => page.evaluate(() => window.__yt.log.filter(x => x === 'rate 0.75').length)).toBeGreaterThan(0)
  await expect(cover).toContainText('What did they say?')
  await options.filter({ hasNotText: LINES[k] }).first().click()
  await check(page).click()
  await expect(cover).toHaveCount(0)
  await expect(page.locator('.option.right')).toContainText(LINES[k])
  await expect(page.locator('.clipq-answer')).toContainText(`-${k}.`)
  await expect.poll(async () => (await log(page)).map(e => [e.s, e.v, e.o])).toEqual([['clip', 'pick', 0]])
  expect(await page.evaluate(k => JSON.parse(localStorage.getItem(k)).words, KEY)).toEqual({}) // picking proves nothing about single words
  await more(page).click()
  for (let n = 1; n < 9; n++) { // the other seven, then the missed one again
    await expect(cover).toContainText('What did they say?')
    await options.filter({ hasText: LINES[await asked(page)] }).first().click()
    await check(page).click()
    await expect(page.locator('.clipq .lesson-foot')).toHaveClass(/ok/)
    await more(page).click()
  }
  await expect(page.locator('.clipq-end')).toContainText('7 of 8')
  await expect(page.locator('.clipq-end li')).toHaveCount(1)
  const s = await page.evaluate(k => JSON.parse(localStorage.getItem(k)), KEY)
  expect(s.xp).toBe(30) // 2 for each line and 2 more for each one caught, nothing for the second look
  expect(s.answers.log.map(e => e.n || 0)).toEqual([0, 0, 0, 0, 0, 0, 0, 0, 1])
  await page.goBack()
  await expect(page.locator('.clipq')).toHaveCount(0)
  await expect(page.locator('.watch')).toBeVisible()
})
test('clips: typing marks what was missed and counts the words heard; leaving early keeps the XP', async ({ page }) => {
  await clips(page)
  await page.locator('.clipq .seg button', { hasText: 'Type' }).click()
  await page.getByRole('button', { name: '▶ Start' }).click()
  await expect(page.locator('.clipq-cover')).toContainText('What did they say?')
  const k = await asked(page), line = LINES[k]
  await page.locator('.clipq textarea').fill(line.slice(0, 4))
  await check(page).click()
  await expect(page.locator('.clipq-line .tx-miss').first()).toHaveText(line.slice(4))
  await expect(page.locator('.clipq .lesson-foot')).toHaveClass(/bad/)
  const [e] = await log(page), words = await page.evaluate(k => JSON.parse(localStorage.getItem(k)).words, KEY)
  expect(e).toMatchObject({ v: 'type', o: 0, c: line.slice(0, 4), p: [4, 9] })
  expect(Object.keys(words).sort()).toEqual((e.w || []).map(w => w.replace('-', '')).sort())
  await more(page).click()
  await page.getByRole('button', { name: 'I don’t know' }).click()
  await expect.poll(async () => (await log(page)).at(-1).o).toBe(2)
  await page.goBack()
  await expect(page.locator('.clipq')).toHaveCount(0)
  await expect.poll(() => page.evaluate(k => JSON.parse(localStorage.getItem(k)).xp, KEY)).toBe(4)
})
test('clips: a video that can’t be embedded is swapped for others', async ({ page }) => {
  await page.addInitScript(() => { const t = setInterval(() => { if (window.__yt) { window.__yt.bad = ['n_jQGRymHCw']; clearInterval(t) } }, 1) })
  await clips(page)
  await page.getByRole('button', { name: '▶ Start' }).click()
  const cover = page.locator('.clipq-cover'), idk = page.getByRole('button', { name: 'I don’t know' })
  let swapped = false
  for (let n = 0; n < 16 && !(await page.locator('.clipq-end').count()); n++) {
    await expect(cover).toContainText('What did they say?')
    swapped ||= (await page.locator('.clipq-note').count()) > 0
    await idk.click()
    await more(page).click()
  }
  expect(swapped).toBe(true)
  await expect(page.locator('.clipq-end')).toContainText(/0 of [67]/) // 3 lines at most from each of the two that work, plus what was swapped in
})
test('clips: a browser that wants a tap on the video itself is told so', async ({ page }) => {
  await page.addInitScript(() => { const t = setInterval(() => { if (window.__yt) { window.__yt.block = true; clearInterval(t) } }, 1) })
  await clips(page)
  await page.getByRole('button', { name: '▶ Start' }).click()
  await expect(page.locator('.clipq-note')).toContainText('tap ▶ on the video once', { timeout: 15000 })
  await expect(page.locator('.clipq-cover')).toHaveCount(0)
  await page.evaluate(() => { const p = window.__yt.p; p.t = p.late; p.s = 1 }) // the learner taps the video
  await expect(page.locator('.clipq-cover')).toContainText('What did they say?')
})
test('clips: clear words when YouTube, the subtitles or the connection is missing', async ({ page }) => {
  await clips(page, { yt: false })
  await page.getByRole('button', { name: '▶ Start' }).click()
  await expect(page.locator('.clipq-intro')).toContainText('YouTube didn’t load')
  await page.context().setOffline(true)
  await page.getByRole('button', { name: 'Try again' }).click()
  await expect(page.locator('.clipq-intro')).toContainText('You’re offline')
  await page.context().setOffline(false)
  await page.goBack()
  await clips(page, { files: false })
  await expect(page.locator('.clipq-intro')).toContainText('No clips are available')
})

test('the game trains your own due words and Lantern counts the answers', async ({ page }) => {
  const words = { 紧张: { s: 30, d: 5, last: 1, dueAt: 2, due: '2026-01-01', reps: 3, lapses: 0, right: 3, wrong: 0 } }
  await open(page, { ...USED, words })
  await page.locator('.m-tabs button').last().click()
  await page.locator('.m-sheet-grid button', { hasText: 'Game' }).click()
  await page.getByRole('button', { name: 'Play', exact: true }).click()
  await expect(page.locator('.due')).toContainText('1 word due')
  await page.locator('.pin').first().click()
  await page.locator('.act').first().click()
  await page.getByRole('button', { name: 'Start' }).click()
  // Whichever word comes up first: answer it with its tones.
  const text = await page.locator('#panel > p', { hasText: ' · starts with ' }).textContent()
  const w = STARTER.find(x => text === `${x.gloss} · starts with ${x.py[0][0]}`)
  await page.locator('#ans').fill(w.py.join(''))
  await page.locator('#ans').press('Enter')
  await expect.poll(() => page.evaluate(() => localStorage.getItem('zp-answers'))).toContain(w.word)
  await page.goto('/')
  await expect.poll(() => page.evaluate(([k, h]) => JSON.parse(localStorage.getItem(k)).words[h]?.right, [KEY, w.word])).toBe(w.word === '紧张' ? 4 : 1)
  expect(await page.evaluate(() => localStorage.getItem('zp-answers'))).toBe(null)
})

test('story dictation: the story fills in, the box empties, and going over missed lines is a choice', async ({ page }) => {
  await open(page)
  await page.goto('/#/stories')
  await page.locator('.story-card').first().click()
  await page.locator('button', { hasText: 'Dictate' }).first().click()
  const box = page.locator('.tx-in')
  // The answer of each line is only on the page once it was checked.
  const answer = async () => {
    await expect(box).toHaveValue('')
    await box.fill('测')
    await page.keyboard.press('Enter')
    await expect(page.locator('.tx-line').first()).toBeVisible()
    const text = (await page.locator('.dict-story .story-line').last().locator('.line-zh').innerText()).trim()
    await page.keyboard.press('Enter')
    return text
  }
  const lines = []
  while (!(await page.locator('.done-card').isVisible())) {
    const shown = await page.locator('.story-line').count()
    lines.push(await answer())
    expect(shown).toBeLessThan(lines.length * 4)
    await page.waitForTimeout(60)
  }
  expect(lines.length).toBeGreaterThan(3)
  await expect(page.locator('.stat-tile.jade b')).toHaveText(/^\d%$/)
  await expect(page.locator('.done-card .primary')).toHaveText('Finish')
  await page.locator('.done-card button', { hasText: 'you missed' }).click()
  for (const text of lines) {
    await expect(box).toHaveValue('')
    await expect(page.locator('.story-so-far')).not.toContainText(text)
    await box.fill(text)
    await page.keyboard.press('Enter')
    await expect(page.locator('.lesson-foot.ok')).toBeVisible()
    await page.keyboard.press('Enter')
  }
  await expect(page.locator('.stat-tile.jade b')).toHaveText('100%')
  await page.locator('.done-card .primary').click()
  await expect(page.locator('.lesson')).toHaveCount(0)
})

test('flash cards: a word in the example sentence can be looked up without turning the card', async ({ page }) => {
  await open(page)
  await page.goto('/#/words')
  await page.locator('.fc-unit-btn').first().click()
  const card = page.locator('.fc-card')
  // The deck is shuffled, and not every word has a sentence.
  await expect(card).toBeVisible()
  while (!(await page.locator('.fc-ex').count())) { await page.keyboard.press('ArrowRight'); await page.waitForTimeout(50) }
  await page.waitForTimeout(600) // the card has slid in
  await card.click()
  await expect(card).toHaveClass(/flipped/)
  const words = page.locator('.fc-face.back .fc-ex-zh .zw')
  await page.waitForTimeout(700) // the card has finished turning
  // The dictionary is not in git: only the card's own word is sure to have a meaning.
  await words.first().click()
  await expect(page.locator('.zl-pop .zl-zh')).toHaveText(await words.first().innerText())
  await expect(card).toHaveClass(/flipped/)
  await page.locator('.zl-x').click() // it may cover the next word
  const own = page.locator('.fc-face.back .fc-ex-zh .zw.me').first()
  await own.click()
  await expect(page.locator('.zl-pop .zl-zh')).toHaveText(await own.innerText())
  await expect(page.locator('.zl-pop .zl-py')).not.toBeEmpty()
  await expect(card).toHaveClass(/flipped/)
  // Tapping the card with the pop-up open only closes it; the next tap turns the card.
  await page.locator('.fc-face.back .fc-ex-en').click()
  await expect(page.locator('.zl-pop')).toHaveCount(0)
  await expect(card).toHaveClass(/flipped/)
  await page.locator('.fc-face.back .fc-ex-en').click()
  await expect(card).not.toHaveClass(/flipped/)
})

test('flash cards can be limited to one HSK level, on Words and on Review', async ({ page }) => {
  const due = { box: 1, right: 1, wrong: 0, dueAt: 1, due: '2020-01-01', s: 1, d: 5, last: 1 }
  await open(page, { ...USED, words: { 菜单: due, 点菜: due, 服务员: due } })
  const count = async sel => +(await page.locator(sel).innerText()).match(/\d+/)[0]
  await page.goto('/#/words')
  await page.locator('.chip', { hasText: 'All tracks' }).click()
  const start = '.words-head-row .btn.primary'
  const all = await count(start)
  const chips = page.locator('[aria-label="HSK level"] .chip')
  let sum = 0
  for (let k = 1; k < await chips.count(); k++) {
    await chips.nth(k).click()
    const name = await chips.nth(k).innerText()
    sum += await count(start)
    for (const l of await page.locator('.words-unit .level').allInnerTexts()) expect(l).toBe(name)
  }
  expect(sum).toBe(all)
  await page.locator(start).click()
  await expect(page.locator('.fc-title')).toContainText(await chips.last().innerText())
  await page.goBack()
  await page.goto('/#/review')
  const per = (await chips.allInnerTexts()).map(t => +t.split('·')[1])
  expect(per[0]).toBeGreaterThan(0)
  expect(per.slice(1).reduce((a, b) => a + b, 0)).toBe(per[0])
  const k = per.findIndex((n, i) => i > 0 && n > 0)
  await chips.nth(k).click()
  await expect(page.locator('.review-btns .primary')).toContainText(`Review ${per[k]} due`)
})

// Grammar homework. The AI teacher is always answered here; no real one is ever asked.
const MINE = ['今天比昨天热。', '他比我高。', '苹果比西瓜贵。'], POINT = 'food-3b'
const ok = { uses: true, grammatical: true, corrected: '', reason: 'Good.' }
const homework = (page, p = POINT) => page.evaluate(([k, p]) => JSON.parse(localStorage.getItem(k)).homework?.[p], [KEY, p])
async function teacher(page, reply) {
  const asked = []
  await page.route('**/api/homework', async r => { const b = r.request().postDataJSON(); asked.push(b); await reply(r, b, asked.length) })
  return asked
}
async function openPoint(page, title = 'Comparing with 比') {
  await page.goto('/#/grammar')
  await page.reload()
  await page.locator('.gr-card', { hasText: title }).click()
  await expect(page.locator('.gr-point h1')).toHaveText(title)
}
const box = page => page.locator('.gr-box textarea')
async function writeAll(page, list = MINE) { for (const [i, s] of list.entries()) await box(page).nth(i).fill(s) }
const submit = page => page.getByRole('button', { name: /^Hand in/ })

test('grammar homework: hand in, read the corrections, fix the marked one, and it all stays after a reload', async ({ page }) => {
  const asked = await teacher(page, (r, b, n) => r.fulfill({ json: { results: n === 1
    ? [ok, { uses: true, grammatical: false, corrected: '他比我高得多。', reason: 'No 很 in a 比 sentence.' }, ok] : [ok] } }))
  await open(page)
  await tab(page, 'More')
  await page.locator('.m-sheet-grid button', { hasText: 'Grammar' }).click()
  await openPoint(page)
  await expect(page.locator('.gr-examples li')).toHaveCount(5)
  await expect(submit(page)).toBeDisabled()
  await writeAll(page, [MINE[0], '他比我很高。', MINE[2]])
  await page.reload()
  await expect(page.locator('.gr-card', { hasText: 'Comparing with 比' })).toContainText('In progress')
  await openPoint(page)
  await expect(box(page).nth(1)).toHaveValue('他比我很高。') // the draft was kept
  await submit(page).click()
  await expect(page.locator('.gr-try-head')).toContainText('2 of 3 correct')
  await expect(page.locator('.gr-try li.bad')).toHaveCount(1)
  await expect(page.locator('.gr-try li.bad')).toContainText('他比我高得多。')
  await expect(page.locator('.gr-try li.bad')).toContainText('No 很 in a 比 sentence.')
  expect(asked[0]).toEqual({ point: POINT, sentences: [MINE[0], '他比我很高。', MINE[2]] })
  await page.reload()
  await expect(page.locator('.gr-card', { hasText: 'Comparing with 比' })).toContainText('Needs another go')
  await expect(page.locator('.gr-today')).toContainText('Comparing with 比')
  await openPoint(page)
  await page.getByRole('button', { name: 'Fix the marked ones' }).click()
  await expect(box(page)).toHaveCount(1)
  await submit(page).click()
  await expect(page.locator('.gr-problem')).toContainText('hasn’t changed')
  await box(page).fill('他比我高很多。')
  await submit(page).click()
  await expect(page.locator('.gr-try-head').first()).toContainText('All correct')
  expect(asked[1].sentences).toEqual(['他比我高很多。']) // the right ones are not checked, or paid for, twice
  await page.reload()
  await expect(page.locator('.gr-card', { hasText: 'Comparing with 比' })).toContainText('Homework done')
  await openPoint(page)
  await page.locator('.gr-old summary').click()
  await expect(page.locator('.gr-old')).toContainText('他比我很高。')
  // One miss in Insights, under the pattern's name; the second go is not a first try.
  expect((await log(page)).map(e => [e.s, e.q, e.o, e.n])).toEqual([['homework', 'Comparing with 比', 1, undefined], ['homework', 'Comparing with 比', 0, undefined], ['homework', 'Comparing with 比', 1, undefined], ['homework', 'Comparing with 比', 1, 1]])
  await page.goto('/#/insights')
  await page.reload()
  await expect(page.locator('.mis-list li')).toHaveCount(1)
  await expect(page.locator('.mis-list li')).toContainText('You wrote 他比我很高。')
  await expect(page.locator('.mis-list li')).toContainText('Grammar homework')
})

test('grammar homework: with the AI down the work is kept, nothing is marked wrong, and it can be checked later', async ({ page }) => {
  let up = false
  await teacher(page, r => (up ? r.fulfill({ json: { results: [ok, ok, ok] } }) : r.fulfill({ status: 502, json: { error: 'x' } })))
  await open(page)
  await openPoint(page)
  await writeAll(page, [MINE[0], MINE[1], '我喜欢苹果。'])
  await submit(page).click()
  await expect(page.locator('.gr-problem')).toContainText('sentence 3')
  await page.getByRole('button', { name: 'Hand in anyway' }).click()
  await expect(page.locator('.gr-unchecked')).toContainText('nothing has been marked wrong')
  await expect(page.locator('.gr-try li.bad, .gr-try li.ok')).toHaveCount(0)
  await expect(page.locator('.gr-try li').nth(0)).toContainText('The pattern is there.')
  await expect(page.locator('.gr-try li').nth(2)).toContainText('can’t find the pattern')
  expect(await log(page)).toEqual([])
  await page.reload()
  await expect(page.locator('.gr-card', { hasText: 'Comparing with 比' })).toContainText('Waiting to be checked')
  await openPoint(page)
  await expect(page.locator('.gr-try')).toContainText(MINE[1])
  up = true
  await page.getByRole('button', { name: 'Check them now' }).click()
  await expect(page.locator('.gr-try-head')).toContainText('All correct')
  expect((await homework(page)).tries).toHaveLength(1)
})

test('grammar homework: signed out, allowance used up and offline each say so', async ({ page, context }) => {
  let status = 401
  const asked = await teacher(page, r => r.fulfill({ status, json: { error: 'x', message: 'You have used this month’s AI allowance.' } }))
  await open(page)
  await openPoint(page)
  await writeAll(page)
  await submit(page).click()
  await expect(page.locator('.gr-unchecked')).toContainText('signed in')
  status = 402
  await page.getByRole('button', { name: 'Try again' }).click()
  await expect(page.locator('.gr-unchecked')).toContainText('allowance')
  await context.setOffline(true)
  await page.getByRole('button', { name: 'Try again' }).click()
  await expect(page.locator('.gr-unchecked')).toContainText('You’re offline')
  expect(asked).toHaveLength(2)
  expect((await homework(page)).tries[0].items.map(x => x.zh)).toEqual(MINE)
})

test('grammar homework: leaving while it is being checked still saves the marks', async ({ page }) => {
  let answer
  const asked = await teacher(page, r => new Promise(done => { answer = () => done(r.fulfill({ json: { results: [ok, ok, ok] } })) }))
  await open(page)
  await openPoint(page)
  await writeAll(page)
  await submit(page).click()
  await expect(page.locator('.gr-try-head')).toContainText('is reading')
  await page.goBack()
  await expect(page.locator('.gr-list')).toBeVisible()
  await page.locator('.gr-card', { hasText: 'Comparing with 比' }).click()
  await expect(page.locator('.gr-try-head')).toContainText('is reading')
  await page.goBack()
  answer()
  await expect(page.locator('.gr-card', { hasText: 'Comparing with 比' })).toContainText('Homework done')
  expect(asked).toHaveLength(1)
})

test('grammar homework: Enter goes to the next box, but not while a Chinese keyboard is choosing', async ({ page }) => {
  await open(page)
  await openPoint(page)
  await box(page).first().fill(MINE[0])
  await box(page).first().dispatchEvent('keydown', { key: 'Enter', keyCode: 229, isComposing: true, bubbles: true })
  await expect(box(page).first()).toBeFocused()
  await page.keyboard.press('Enter')
  await expect(box(page).nth(1)).toBeFocused()
  await expect(box(page).nth(0)).toHaveValue(MINE[0])
  await expect(box(page).nth(1)).toHaveValue('')
  await box(page).nth(1).fill('Zhège bǐ nàge dà')
  await box(page).nth(2).fill(MINE[2])
  await submit(page).click()
  await expect(page.locator('.gr-problem')).toContainText('no Chinese characters')
})

test('grammar: find a point, look up a word, drill it and come back; Words links here', async ({ page }) => {
  await open(page)
  await page.goto('/#/words')
  await page.reload()
  await page.getByRole('button', { name: '语法 Grammar →' }).click()
  const cards = page.locator('.gr-card')
  const all = await cards.count()
  let sum = 0
  for (const l of [3, 4, 5]) {
    await page.locator('[aria-label="HSK level"] .chip', { hasText: `HSK ${l}` }).click()
    await expect(cards.locator('.level').first()).toHaveText(`HSK ${l}`)
    sum += await cards.count()
  }
  expect(sum).toBe(all)
  await page.locator('[aria-label="HSK level"] .chip').first().click()
  await page.getByPlaceholder(/Search patterns/).fill('interested')
  await expect(cards).toHaveCount(1)
  await cards.click()
  await page.locator('.gr-examples mark', { hasText: '感兴趣' }).first().click()
  await expect(page.locator('.zl-pop')).toContainText('interest')
  await page.keyboard.press('Escape')
  await page.getByRole('button', { name: 'Drill this pattern' }).click()
  await expect(page.locator('.lesson')).toContainText('Interested in')
  const next = page.locator('.lesson-foot .btn.primary'), idk = page.getByRole('button', { name: 'I don’t know' }), end = page.locator('.done-card .btn.primary')
  for (let n = 0; n < 60 && !(await end.count()); n++) {
    if (await idk.count()) await idk.click()
    else if (await next.count()) await next.click()
    await page.waitForTimeout(30)
  }
  await end.click()
  await expect(page.locator('.gr-point h1')).toContainText('Interested in')
  await expect(page.locator('.gr-point')).toContainText('Last drilled just now')
  expect(await page.evaluate(() => document.documentElement.scrollWidth - innerWidth)).toBeLessThanOrEqual(0)
  await page.goBack()
  await expect(page.locator('.gr-list')).toBeVisible()
})

// ---------- Theater: watch with dictation ----------
// A 12-second test picture stands in for the episode, with lines at known times.
const cue = (zh, start, end, more) => ({ s: '丝雨', zh, py: 'x', en: `english ${start}`, tokens: [...zh].map(t => (/\p{P}/u.test(t) ? { t } : { t, p: 'x', e: 'x' })), start, end, ...more })
const LINES3 = [cue('今天星期五。', 0.6, 1.4), cue('你好，小子。', 1.42, 2, { en_audio: true }), cue('我不卖。', 2.02, 2.8), cue('先去医院。', 4, 4.8), cue('然后吃面。', 4.82, 5.6), cue('……这次你用对了。', 9, 9.8)]
async function theater(page, { video = true } = {}) {
  await page.addInitScript(() => localStorage.setItem('lantern-subs-prefs', JSON.stringify({ list: true, autoPause: true })))
  const file = await readFile(new URL('./fixtures/clip.webm', import.meta.url))
  await page.route('**/theater-video/series-ep03.subs.json', r => r.fulfill({ json: { cues: LINES3 } }))
  // The hosted app answers a missing file with its start page.
  if (!video) await page.route('**/series/ep03.mp4', r => r.fulfill({ contentType: 'text/html', body: '<!doctype html>' }))
  if (video) await page.route('**/series/ep03.mp4', r => {
    const [, a, b] = r.request().headers().range?.match(/bytes=(\d+)-(\d*)/) || [0, 0, '']
    const end = b ? +b : file.length - 1
    return r.fulfill({ status: 206, contentType: 'video/webm', body: file.subarray(+a, end + 1), headers: { 'accept-ranges': 'bytes', 'content-range': `bytes ${a}-${end}/${file.length}` } })
  })
  await open(page)
  await page.goto('/#/theater')
  await page.locator('.th-series .th-card', { hasText: 'Friday' }).click()
}
const film = (page, f) => page.locator('video').evaluate((v, f) => (f === 'paused' ? v.paused : f === 'rate' ? v.playbackRate : v.currentTime), f)

test('theater dictation: stops after a line, hides its text, marks the answer, goes on; switched off it just plays', async ({ page }) => {
  await theater(page)
  const sw = page.getByRole('switch', { name: /Dictation/ }), box = page.getByLabel('Type what you heard'), player = page.locator('.thv')
  await expect(player).toContainText('今天星期五') // the transcript is open
  await sw.click()
  await expect(sw).toHaveAttribute('aria-checked', 'true')
  for (const x of ['今天星期五', '我不卖', '先去医院', 'english 0.6']) await expect(player).not.toContainText(x)
  await expect(player).toContainText('你好，小子') // spoken in English: not asked, so not hidden
  await page.getByRole('button', { name: /Play episode/ }).click()

  // The line ends, playback stops before the next one, and its text is nowhere on the page.
  await expect(box).toBeFocused()
  expect(await film(page, 'paused')).toBe(true)
  expect(await film(page)).toBeGreaterThan(1.3)
  expect(await film(page)).toBeLessThan(1.45)
  expect(await page.content()).not.toContain('今天星期五')
  expect(await page.content()).not.toContain('english 0.6')
  await page.getByRole('button', { name: /Slow/ }).click()
  await expect.poll(() => film(page, 'rate')).toBe(0.7)
  await expect.poll(() => film(page, 'paused')).toBe(true)
  await expect(box).toBeFocused()

  // Keys belong to the box while typing; Enter that ends a pinyin word is not the answer.
  await box.pressSequentially('r ')
  expect(await film(page, 'paused')).toBe(true)
  await box.fill('今天星期')
  await box.dispatchEvent('keydown', { key: 'Enter', keyCode: 229, isComposing: true, bubbles: true })
  await expect(box).toBeVisible()
  await box.press('Enter')
  await expect(page.locator('.tdi-miss')).toHaveText('五')
  await expect(page.locator('.tdi')).toContainText('80% caught')
  await expect(page.locator('.ss-cue')).toContainText('english 0.6') // now the captions are back, to tap
  await page.keyboard.press('Enter') // Continue has the focus

  // The English line plays through; the next question starts empty.
  await expect(box).toBeVisible()
  await expect(box).toHaveValue('')
  expect(await film(page)).toBeGreaterThan(2.6)
  await box.fill('我不')
  // Off in the middle of the question: the film goes on, with no pause at the next lines.
  await sw.click()
  await expect(page.locator('.tdi')).toHaveCount(0)
  await expect.poll(() => film(page), { timeout: 8000 }).toBeGreaterThan(6.5)
  expect(await film(page, 'paused')).toBe(false)
  await expect(player).toContainText('先去医院')
  await expect(page.locator('.tdi')).toHaveCount(0)

  // On again: from the next line. "I don't know" counts, a skipped line does not.
  await sw.click()
  await expect(player).not.toContainText('这次你用对了')
  await expect(box).toBeVisible({ timeout: 8000 })
  await page.getByRole('button', { name: 'I don’t know' }).click()
  await expect(page.locator('.tdi')).toContainText('Here it is')
  await expect(page.locator('.tdi-note')).toContainText('2 lines') // 4 of 5 and 0 of 6
  await expect(page.locator('.tdi-note')).toContainText('36%')
  const state = await page.evaluate(k => JSON.parse(localStorage.getItem(k)), KEY)
  expect(state.answers.log.map(e => [e.s, e.o, e.p])).toEqual([['tdict', 0, [4, 5]], ['tdict', 2, [0, 6]]])
  await page.getByRole('button', { name: /Continue/ }).click()
  await expect(page.locator('.thv-score')).toContainText('36%', { timeout: 8000 })
  await expect(page.getByRole('button', { name: /Episode 4/ })).toBeVisible()
})

test('theater dictation: skipping, jumping, and moving the video by hand', async ({ page }) => {
  await theater(page)
  const box = page.getByLabel('Type what you heard')
  await page.getByRole('button', { name: /Play episode/ }).click()
  await page.getByRole('switch', { name: /Dictation/ }).click()
  await expect(box).toBeVisible()
  await page.getByRole('button', { name: 'Skip line' }).click()
  await expect(box).toHaveCount(0)
  await page.locator('.ss-li').nth(3).click() // a hidden line in the transcript: jump there
  await expect(box).toBeVisible()
  expect(await film(page)).toBeGreaterThan(4.6)
  expect(await film(page)).toBeLessThan(4.83)
  await page.locator('video').evaluate(v => { v.currentTime = 8.5; v.play() }) // the video's own controls
  await expect(box).toHaveCount(0)
  await expect(box).toBeVisible()
  expect(await film(page)).toBeGreaterThan(9.7)
  await expect(page.locator('.tdi-note')).toContainText('Stops after each line') // nothing attempted, nothing scored
})

test('theater: an episode without its video file says so', async ({ page }) => {
  await theater(page, { video: false })
  await expect(page.getByRole('alert')).toContainText('This video isn’t available here')
  await page.getByRole('button', { name: 'Back to Theater' }).click()
  await expect(page.locator('.th-series')).toBeVisible()
})

// A release renames the files that load on demand, so a tab left open across one asks for a file that is gone.
test('an old tab picks up the new version by itself when a screen is missing', async ({ page }) => {
  let old = true
  await page.route('**/assets/TheaterVideo-*.js', r => (old ? r.fulfill({ status: 404, body: '' }) : r.fallback()))
  await open(page)
  await page.goto('/#/theater')
  const reloaded = page.waitForEvent('load')
  await page.locator('.th-series .th-card', { hasText: 'Friday' }).click()
  await reloaded
  old = false
  await expect(page.locator('.crash')).toHaveCount(0)
  await page.locator('.th-series .th-card', { hasText: 'Friday' }).click()
  await expect(page.locator('.thv')).toBeVisible()
})

test('a screen that stays missing shows the error once, and Back to home loads the app afresh', async ({ page }) => {
  await page.route('**/assets/TheaterVideo-*.js', r => r.fulfill({ status: 404, body: '' }))
  await open(page)
  await page.goto('/#/theater')
  const card = page.locator('.th-series .th-card', { hasText: 'Friday' })
  const reloaded = page.waitForEvent('load')
  await card.click()
  await reloaded
  await card.click()
  await expect(page.locator('.crash')).toBeVisible()
  const home = page.waitForEvent('load')
  await page.getByRole('button', { name: 'Back to home' }).click()
  await home
  await expect(page.locator('.crash')).toHaveCount(0)
  await expect(page.locator('.m-tabs')).toBeVisible()
  errors = errors.filter(e => !/dynamically imported module/.test(e))
})
