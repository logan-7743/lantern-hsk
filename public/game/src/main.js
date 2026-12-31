import { $, h, zh, show, shot, screen, next, options } from './ui.js'
import { unlock } from './sound.js'
import { inApp, load } from './hero.js'
import { town } from './town.js'

for (const e of ['pointerdown', 'keydown']) addEventListener(e, unlock, { once: true, capture: true })
options()
$('#o-app').hidden = !inApp
const bank = load()
if (location.hash === '#map') { history.replaceState(null, '', location.pathname); await bank; town() } else {
  screen('title'); shot('four')
  show(h('h1', { lang: 'zh' }, '嘴炮', h('small', { lang: 'en' }, 'Trash Talk')),
    h('p', {}, 'Logan came to 新海 to start a company. His Chinese is terrible, a crime boss wants him gone, and a monkey has his glasses. Every word you learn makes him stronger.'),
    h('p', { class: 'dim' }, 'Crude jokes, swearing and cartoon violence. Best with sound.'), next('Play', async () => { await bank; town() }))
}
