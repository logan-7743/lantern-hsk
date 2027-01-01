import { $, h, zh, show, shot, screen, next, options, read } from './ui.js'
import { unlock } from './sound.js'
import { inApp, load, wordsOf } from './hero.js'
import { town } from './town.js'
import { bag } from './gym.js'

for (const e of ['pointerdown', 'keydown']) addEventListener(e, unlock, { once: true, capture: true })
options()
$('#game').classList.toggle('in-app', inApp) // shows the ways back to Lantern
const bank = load(), hash = location.hash
// #train: a Lantern lesson sent him to hit the bag with one unit's words. zp-focus = { id, unit, title, track, words: [hanzi], t: when }, good for ten minutes.
const focus = hash === '#train' ? read('zp-focus', null) : null, sent = focus && Array.isArray(focus.words) && Date.now() - focus.t < 6e5
if (hash === '#map' || hash === '#train') history.replaceState(null, '', location.pathname)
if (sent && (await bank, wordsOf(focus.words).length)) bag({ ...focus, title: focus.title || 'your lesson' })
else if (hash === '#map') { await bank; town() } else {
  screen('title'); shot('four')
  show(h('h1', { lang: 'zh' }, '嘴炮', h('small', { lang: 'en' }, 'Trash Talk')),
    h('p', {}, 'Logan came to 新海 to start a company. His Chinese is terrible, a crime boss wants him gone, and a monkey has his glasses. Every word you learn makes him stronger.'),
    h('p', { class: 'dim' }, 'Crude jokes, swearing and cartoon violence. Best with sound.'), next('Play', async () => { await bank; town() }))
}
