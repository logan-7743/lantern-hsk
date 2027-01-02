// Shared screen code: pictures, captions, the answer box, and the "listen, then play it back" pad.
import { LEVELS } from './levels/index.js'
import { judge, pretty, typed } from './logic.js'
import { voice, stopVoice, sfx, setSound, setMusic } from './sound.js'

export const $ = s => document.querySelector(s)
const game = $('#game'), panel = $('#panel'), stage = $('#stage')
export const h = (tag, props = {}, ...kids) => {
  const e = document.createElement(tag)
  for (const [k, v] of Object.entries(props)) k.startsWith('on') ? e.addEventListener(k.slice(2), v) : k === 'class' ? e.className = v : e.setAttribute(k, v)
  e.append(...kids.flat().filter(k => k != null && k !== false)); return e
}
export const zh = (t, c = '') => h('span', { lang: 'zh', class: c }, t)
export const show = (...kids) => { panel.replaceChildren(...kids.flat().filter(Boolean)); panel.scrollTop = 0 }
export const read = (k, d) => { try { return JSON.parse(localStorage.getItem(k)) ?? d } catch { return d } }
export const save = (k, v) => { try { localStorage.setItem(k, JSON.stringify(v)) } catch { /* private window: play on without saving */ } }
export const wait = ms => new Promise(r => setTimeout(r, ms))

// ---- pictures
const POS = { pang: '55% 12%', down: '35% 75%', finger: '35% 40%', logan: '35% 12%', cringe: '50% 45%', flat: '50% 20%', siyu: '50% 20%', four: '50% 0%', s_down: '50% 60%', s_duck: '50% 25%',
  mat_stance: '50% 8%', mat_shot: '50% 25%', run_easy: '50% 8%', run_fast: '50% 12%', run_dead: '50% 30%', mat_pin: '50% 55%', lift_floor: '50% 35%', n_shop: '50% 60%', n_nap: '50% 40%', n_soup: '50% 40%', c_chase: '50% 40%', c_fall: '50% 60%', b_pose: '50% 30%', b_sit: '50% 40%' }
export const preload = names => { for (const n of new Set(names)) new Image().src = `assets/art/${n}.webp` }
export function shot(name) {
  const old = $('#shot'), img = old.cloneNode()
  img.src = `assets/art/${name}.webp`; img.style.setProperty('--pos', POS[name] || '50% 15%'); old.replaceWith(img)
}
export function hit(cls = '') { stage.className = ''; void stage.offsetWidth; stage.className = 'hit ' + cls }
export function slam(text, bad) { const s = $('#slam'); s.className = ''; s.textContent = text; void s.offsetWidth; s.className = 'on' + (bad ? ' bad' : '') }

let clock = 0
export const screen = n => { game.dataset.screen = n; clearInterval(clock); $('#tally').textContent = '' }
export const tally = t => { $('#tally').textContent = t }
const NAME = { ...Object.fromEntries(LEVELS.map(l => [l.id, l.zh])), siyu: '丝雨', owner: '老板', lei: '雷总', tielan: '铁兰', bai: '白师父', rider: '小雪', door: '门里' }
// [who, Chinese, pinyin, English] as a caption
export const spoken = ([who, t, py, en], withPy) => h('p', { class: 'note' }, zh(NAME[who], 'who'), zh(t), withPy && h('span', { class: 'py' }, ' ' + py), h('span', { class: 'en' }, ' ' + en))
export const sayAs = (who, line, id, min = 1100) => { show(spoken([who, ...line])); return Promise.all([voice(id), wait(min)]) }

// One button that continues. Enter works too, but not the same key press that sent the answer.
export function next(label, fn, ...also) {
  const b = h('button', { class: 'go', onclick: () => { if (b.disabled) return; b.disabled = true; stopVoice(); fn() } }, label)
  setTimeout(() => b.isConnected && b.focus({ preventScroll: true }), 350)
  return h('div', { class: 'row' }, b, ...also)
}

const card = l => h('li', {}, h('button', { onclick: () => voice(l.id + '-word'), 'aria-label': `Hear ${l.gloss}` },
  zh(l.word), h('span', {}, pretty(l.py.join(''))), h('span', { class: 'code' }, l.py.join('')), h('span', {}, l.gloss)))
export const words = ls => { const u = h('ul', { class: 'words' }, ...ls.map(card)); u.querySelectorAll('[lang]').forEach(s => { const b = h('b', { lang: 'zh' }, s.textContent); s.replaceWith(b) }); return u }


// ---- options
export const opt = { en: true, time: true, snd: true, mus: true, ...read('zp-opts', {}) }
const OPTS = [['#o-en', 'en'], ['#o-time', 'time'], ['#o-snd', 'snd'], ['#o-mus', 'mus']]
export function options() {
  for (const [id, k] of OPTS) $(id).setAttribute('aria-pressed', opt[k])
  game.classList.toggle('no-en', !opt.en); setSound(opt.snd); setMusic(opt.mus && opt.snd); save('zp-opts', opt)
  const c = $('#clock'); if (c) c.style.visibility = opt.time ? '' : 'hidden'
}
for (const [id, k] of OPTS) $(id).addEventListener('click', () => { opt[k] = !opt[k]; options(); $('#ans')?.focus() })
// Leaving in the middle of anything reloads onto the map. Everything worth keeping is already saved.
$('#o-map').addEventListener('click', () => { if (game.dataset.screen === 'walk') save('zp-3d', false); location.hash = 'map'; location.reload() })

// ---- the answer box. A fully right answer on the clock also gets `fast`: 0, 1 or 2.
export function ask(l, top, secs, said, done) {
  clearInterval(clock)
  let over = false, left = secs * 1000, timed = opt.time
  const gap = h('span', { class: 'gap' }, '□'.repeat([...l.word].length)), bar = h('b'), clk = h('div', { id: 'clock' }, bar)
  const inp = h('input', { id: 'ans', autocomplete: 'off', autocapitalize: 'off', autocorrect: 'off', spellcheck: 'false', enterkeyhint: 'send', maxlength: '40', 'aria-label': 'The missing word', placeholder: 'Pinyin, like hao3',
    oninput: () => { gap.textContent = pretty(inp.value) || '□'.repeat([...l.word].length) } })
  const finish = r => { if (over) return; over = true; clearInterval(clock); done(r.kind === 'crit' && timed && opt.time ? { ...r, fast: typed(l, r.word, secs - left / 1000) } : r) }
  const send = e => { e.preventDefault(); if (inp.value.trim()) finish(judge(l, inp.value)) }
  const tone = (mark, n) => h('button', { type: 'button', 'aria-label': `Tone ${n}`, onpointerdown: e => e.preventDefault(), onclick: () => { inp.setRangeText(String(n), inp.selectionStart, inp.selectionEnd, 'end'); inp.dispatchEvent(new Event('input')); inp.focus() } }, mark)
  show(opt.time && clk, ...top,
    h('p', { class: 'say' }, zh(l.pre), gap, zh(l.post)), l.en && h('p', {}, l.en),
    h('form', { onsubmit: send }, inp, h('div', { class: 'tones' }, tone('ā', 1), tone('á', 2), tone('ǎ', 3), tone('à', 4)), h('button', { class: 'go' }, 'Say it')))
  inp.focus({ preventScroll: true })
  if (!opt.time) return
  // The clock waits for him to finish talking. It counts real time but skips time spent in another tab.
  let last = 0, beep = 5
  said.then(() => {
    if (over || !inp.isConnected) return
    last = performance.now()
    clock = setInterval(() => {
      const now = performance.now()
      if (!opt.time) timed = false
      if (!document.hidden && opt.time) left -= Math.min(now - last, 250)
      last = now
      bar.style.transform = `scaleX(${Math.max(0, left / secs / 1000)})`; clk.classList.toggle('late', left < 5000)
      if (left < beep * 1000 && beep > 0) { beep--; sfx.tick() }
      if (left <= 0) finish({ kind: 'slow' })
    }, 60)
  })
}
export const askFor = (l, top, secs, said = wait(0)) => new Promise(done => ask(l, top, secs, said, done))
export const filled = (l, word, cls) => h('p', { class: 'say' }, zh(l.pre), zh(word, 'gap ' + cls), zh(l.post))
export const answerLine = l => [h('p', {}, '✓ ', zh(l.word), ` ${pretty(l.py.join(''))} = ${l.gloss}`), h('p', { class: 'say' }, zh(l.pre + l.word + l.post)), h('p', { class: 'en' }, l.en)]

// ---- listen, then play it back
export const ARROW = { left: '←', up: '↑', down: '↓', right: '→' }
// The compass pad, laid out like a map. Its keys sit in the same square on a keyboard (Q W E / A D / Z X C), and on a number pad.
const ROSE = [['nw', '↖', 'Q', 7], ['n', '↑', 'W', 8], ['ne', '↗', 'E', 9], ['w', '←', 'A', 4], null, ['e', '→', 'D', 6], ['sw', '↙', 'Z', 1], ['s', '↓', 'X', 2], ['se', '↘', 'C', 3]]
const ROSE_KEY = Object.fromEntries(ROSE.filter(Boolean).flatMap(([d, , k, n]) => [['Key' + k, d], ['Numpad' + n, d]]).concat([['ArrowUp', 'n'], ['ArrowDown', 's'], ['ArrowLeft', 'w'], ['ArrowRight', 'e']]))
const ROSE_NAME = { n: 'north', e: 'east', s: 'south', w: 'west', ne: 'northeast', se: 'southeast', sw: 'southwest', nw: 'northwest' }
export const mark = d => ARROW[d] || ROSE.find(r => r?.[0] === d)[1]
const KEY = { ArrowLeft: 'left', ArrowRight: 'right', ArrowUp: 'up', ArrowDown: 'down' }
// seq: what is said. With `options` (two words) the answers are ← and → for the words; otherwise they are directions (eight of them with `compass`), and anything without a dir is a fake to skip.
// You can start pressing as the last one is said. Resolves { ok, slow }.
export async function echo({ seq, ms, options: two, compass, onReady }) {
  const val = c => two ? c : c.dir, want = seq.map(val).filter(Boolean)
  let press = null
  const cap = h('p', { class: 'taunt' }, '…'), dots = h('p', { class: 'dots', 'aria-hidden': 'true' }, ...want.map(() => h('i')))
  const btn = (v, cls, label, ...kids) => h('button', { class: cls, 'aria-label': label, onpointerdown: e => { e.preventDefault(); press?.(v) }, onclick: e => { if (!e.detail) press?.(v) } }, ...kids)
  const pad = two ? h('div', { class: 'picks duel' }, ...two.map(w => btn(w, 'pick word', w.zh, h('b', { lang: 'zh' }, w.zh), h('span', {}, opt.snd ? `${w.py} · ${w.en}` : w.en))))
    : compass ? h('div', { class: 'pad rose' }, ...ROSE.map(r => r ? btn(r[0], '', ROSE_NAME[r[0]], r[1], h('small', { 'aria-hidden': 'true' }, r[2])) : h('i')))
    : h('div', { class: 'pad' }, ...Object.keys(ARROW).map(d => btn(d, d, d, ARROW[d])))
  const keys = e => { const d = e.metaKey || e.ctrlKey || e.altKey ? null : compass ? ROSE_KEY[e.code] : KEY[e.key]; if (!d) return; e.preventDefault(); if (!e.repeat) press?.(two ? { left: two[0], right: two[1] }[d] : d) }
  addEventListener('keydown', keys)
  show(cap, want.length > 1 && dots, pad); onReady?.()
  await wait(two ? 900 : 350 + Math.random() * 400)
  let result, n = 0
  const done = new Promise(r => { result = r })
  for (const [i, c] of seq.entries()) {
    const said = voice(c.id), heard = await said.started
    if (!opt.snd || !heard) cap.textContent = i ? `${cap.textContent}  ${c.py}` : c.py // no sound: read it instead
    if (i < seq.length - 1) { await Promise.all([said, wait(opt.snd ? 0 : 700)]); continue }
    if (opt.snd && heard) cap.textContent = two ? want.length > 1 ? 'In what order?' : 'Which one?' : 'Now!'
    press = v => { if (v !== want[n]) return result({ ok: false }); dots.children[n]?.classList.add('on'); sfx.tick(); if (++n === want.length) result({ ok: true }) }
    setTimeout(() => result({ ok: false, slow: true }), opt.time ? ms : 30000)
  }
  const r = await done
  press = null; removeEventListener('keydown', keys)
  cap.replaceChildren(r.ok ? '✓ ' : '✗ ', ...seq.flatMap((c, i) => [i ? '  ' : '', zh(c.zh), two ? ` ${c.py}` : c.dir ? ` ${mark(c.dir)}` : ` = ${c.en}`]))
  return r
}
