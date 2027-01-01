// 影院: short scenes from the animated series that Lantern hosts. The line being said sits under the picture, then there is a quiz, and right answers pay.
// The scenes are in cinema.js (scripts/course.mjs). The films themselves are only on Lantern's own site, so on its own the game shows the script instead.
import FILMS from './cinema.js'
import { pretty } from './logic.js'
import { $, h, zh, show, shot, screen, next, opt } from './ui.js'
import { sfx, music, voice, stopVoice } from './sound.js'
import { bank, hero, keep, learn, earn, source, TRACKS } from './hero.js'
import { town } from './town.js'

const PAY = 5 // a scene's own question, the first time through. After that ¥1: no living off one film.
const mix = l => l.map(o => ({ o, x: Math.random() })).sort((a, b) => a.x - b.x).map(o => o.o)
const han = t => /[\u3400-\u9fff]/.test(t) ? zh(t) : t
const where = f => { const t = TRACKS.find(t => t.id === f.track), u = t?.units.find(u => u.id === f.unit); return t ? ` · ${t.title}${u ? ': ' + u.title : ''}` : '' }
let film = null
const close = () => { if (film) { film.pause(); film.removeAttribute('src'); film.load(); film.remove(); film = null } }

export function cinema() {
  close(); screen('gym'); shot('four'); music('town')
  const seen = hero.flags.films || {}, mine = source()?.id
  if (!FILMS.length) return show(h('h2', {}, zh('影院'), ' Cinema'), h('p', {}, 'Nothing showing yet. The projectionist is asleep on the only reel.'), next('Back to town', town))
  show(h('div', { class: 'row head' }, h('h2', {}, zh('影院'), ' Cinema'), h('p', { class: 'dim' }, 'Watch a scene, then answer for it.')),
    h('div', { class: 'picks film' }, ...[...FILMS].sort((a, b) => (b.track === mine) - (a.track === mine)).map(f => h('button', { class: 'pick', onclick: () => watch(f) },
      h('b', {}, f.zh && zh(f.zh), f.title, h('small', { class: 'how' + (f.id in seen ? '' : ' Medium') }, f.id in seen ? '✓ Watched' : 'New')),
      h('span', {}, `Episode ${f.ep} · ${Math.round(f.end - f.start)} seconds${where(f)}`), f.track === mine && h('span', { class: 'prep' }, 'Fits the track you’re on.')))),
    h('div', { class: 'row' }, h('button', { class: 'alt', onclick: town }, 'Back to town')))
}

function watch(f) {
  close(); stopVoice(); screen('film'); music('film') // no such song, so the band stops
  const sub = h('div', { class: 'sub' }), say = h('p', { class: 'dim' }, 'Tap the picture to pause.'), v = film = h('video', { id: 'film', playsinline: '', preload: 'auto', poster: f.poster, src: `${f.src}#t=${f.start},${f.end}` })
  let at = -2, over = false
  const put = l => sub.replaceChildren(...(l ? [h('p', { class: 'taunt' }, l.s && zh(l.s, 'who'), zh(l.zh)), h('p', { class: 'py' }, l.py), h('p', { class: 'en' }, l.en)] : [h('p', { class: 'taunt' }, '…')]))
  const play = () => { over = false; v.muted = !opt.snd; if (v.readyState && (v.currentTime < f.start - .5 || v.currentTime >= f.end - .2)) v.currentTime = f.start; v.play().catch(e => { if (v === film && e.name === 'NotAllowedError') say.textContent = 'Tap the picture to start.' }) }
  const again = () => h('button', { class: 'alt', onclick: () => { if (v.readyState) v.currentTime = f.start; play(); playing() } }, 'Replay'), back = () => h('button', { class: 'alt', onclick: cinema }, 'Back')
  const playing = () => show(h('h2', {}, f.zh && zh(f.zh), f.zh && ' ', f.title), sub, say, h('div', { class: 'row' }, again(), h('button', { class: 'alt', onclick: () => quiz(f) }, 'Skip to the quiz'), back()))
  const done = () => { over = true; show(h('h2', {}, f.zh && zh(f.zh), f.zh && ' ', f.title), sub, next('Answer for it', () => quiz(f), again(), back())) }
  // The line stays up until the next one starts. The picture stops where the scene does.
  const loop = () => {
    if (v !== film) return
    const t = v.currentTime, i = f.lines.findLastIndex(l => l.start <= t + .05)
    if (i !== at) { at = i; put(f.lines[i]) }
    if (!over && (t >= f.end - .05 || v.ended)) { v.pause(); done() }
    requestAnimationFrame(loop)
  }
  v.addEventListener('loadedmetadata', () => { if (Math.abs(v.currentTime - f.start) > .5) v.currentTime = f.start })
  v.addEventListener('click', () => v.paused ? play() : v.pause())
  v.addEventListener('error', () => { if (v === film) script(f) })
  $('#stage').append(v); put(); playing(); play(); loop()
}
// No film here: the script, and the quiz if they want it.
function script(f) {
  close(); screen('gym'); shot('four'); music('town')
  show(h('h2', {}, f.zh && zh(f.zh), f.zh && ' ', f.title), h('p', {}, 'The film only plays inside Lantern, where the series lives. Here it’s a table read.'),
    ...f.lines.map(l => h('p', { class: 'note' }, l.s && zh(l.s, 'who'), zh(l.zh), h('span', { class: 'py' }, ' ' + l.py), h('span', { class: 'en' }, ' ' + l.en))),
    next('Answer for it', () => quiz(f), h('button', { class: 'alt', onclick: cinema }, 'Back')))
}

// Up to three warm-ups from the scene's words (they count as reviews), then the scene's own questions. options: [{ text }], answer: which one.
function questions(f) {
  const warm = mix(f.words.map(w => bank.find(b => b.word === w)).filter(Boolean)).slice(0, 3).map(w => {
    const wrong = bank.filter(b => b.word !== w.word && b.gloss !== w.gloss).map(b => ({ b, x: Math.random() + Math.abs(b.level - w.level) })).sort((a, b) => a.x - b.x).slice(0, 3).map(o => o.b), options = mix([w, ...wrong])
    return { w, q: `How do you say “${w.gloss}”?`, options: options.map(o => ({ text: o.word })), answer: options.indexOf(w) }
  })
  return [...warm, ...f.questions.map(q => ({ q: q.q, options: q.options.map(text => ({ text: String(text) })), answer: q.answer }))]
}
const one = (q, i, n) => new Promise(go => {
  const keys = e => { if (!e.repeat && q.options[e.key - 1]) { e.preventDefault(); end(e.key - 1) } }, end = k => { removeEventListener('keydown', keys); go(k) }
  addEventListener('keydown', keys)
  show(h('p', { class: 'dim' }, `Question ${i + 1} of ${n}`), h('h2', {}, han(q.q)), h('div', { class: 'picks menu' }, ...q.options.map((o, k) => h('button', { class: 'pick', onclick: () => end(k) }, h('span', {}, h('small', {}, `${k + 1}  `), han(o.text))))))
})
async function quiz(f) {
  close(); screen('gym'); shot('four'); music('town')
  const qs = questions(f), first = !(f.id in (hero.flags.films || {})), money = hero.money
  let right = 0
  for (const [i, q] of qs.entries()) {
    const got = await one(q, i, qs.length), ok = got === q.answer, a = q.options[q.answer]
    if (ok) right++
    if (q.w) { learn(q.w, ok ? 'crit' : 'miss', 'stamina', .5); voice(q.w.id + '-word') } else if (ok) earn(first ? PAY : 1, first && 'tech', .4)
    ok ? sfx.coin() : sfx.dud()
    await new Promise(go => show(h('p', { class: 'verdict ' + (ok ? 'crit' : 'bad') }, ok ? 'Right.' : ['Not: ', han(q.options[got].text)]), h('p', {}, han(q.q)), h('p', { class: 'say' }, '✓ ', han(a.text), q.w && ` ${pretty(q.w.py.join(''))}`), next(i < qs.length - 1 ? 'Next' : 'Lights up', go)))
  }
  hero.flags.films = { ...hero.flags.films, [f.id]: Math.max(hero.flags.films?.[f.id] || 0, right) }; keep()
  if (right) sfx.up()
  show(h('h2', {}, qs.length ? `${right} of ${qs.length}.` : 'No questions on this one. Lucky.'), hero.money > money && h('p', { class: 'gains' }, h('span', {}, `¥${hero.money - money}`)),
    h('p', {}, !qs.length ? '' : !right ? 'Were you watching the film or the couple in the back row?' : right === qs.length ? 'Not one wrong. The usher salutes you.' : first ? 'Watch it again and the ones you missed get easier.' : 'Second showings pay ¥1 an answer. The words still count.'),
    next('Back to the cinema', cinema, h('button', { class: 'alt', onclick: () => watch(f) }, 'Watch it again'), h('button', { class: 'alt', onclick: town }, 'Back to town')))
}
