// The showcase on the home page: slides between its panels by itself until somebody touches it.
// Without this script the panels are a row you can swipe or scroll, and the tabs are plain links to them.
const show = document.querySelector('.show')
const stage = show.querySelector('.stagebox'), toggle = show.querySelector('.toggle')
const panels = [...show.querySelectorAll('.panel')], tabs = [...show.querySelectorAll('.tabs a')]
const calm = matchMedia('(prefers-reduced-motion: reduce)')
const MOVE = { duration: 650, easing: 'cubic-bezier(.32, .72, 0, 1)' }

let at = 0, auto = !calm.matches // auto: go on to the next panel when this one's time is up
let paused = false // by the button
let clock = null // the progress line under the active tab; its end is what moves the show on
let moving = []
const holds = new Set() // reasons to wait for a moment: hidden, away; hover and focus only hold back the next slide

stage.scrollLeft = 0
show.classList.add('js')
show.querySelector('.tabs').setAttribute('role', 'tablist')
tabs.forEach((t, i) => {
  t.setAttribute('role', 'tab')
  t.setAttribute('aria-controls', panels[i].id)
  panels[i].setAttribute('role', 'tabpanel')
  panels[i].setAttribute('aria-labelledby', t.id)
})
mark()
start()
// The stills are fetched once the page itself is done, before their panel can come round.
const fetchStills = () => show.classList.add('near')
if (document.readyState === 'complete') setTimeout(fetchStills, 1500)
else addEventListener('load', () => setTimeout(fetchStills, 1500))

function mark() {
  tabs.forEach((t, i) => { t.setAttribute('aria-selected', i === at); t.tabIndex = i === at ? 0 : -1 })
  panels.forEach((p, i) => { p.classList.toggle('on', i === at); if (i === at) p.classList.add('live'); p.inert = i !== at })
}
function start() {
  clock?.cancel()
  clock = calm.matches ? null : tabs[at].querySelector('i').animate([{ transform: 'scaleX(0)' }, { transform: 'none' }], { duration: +panels[at].dataset.ms, fill: 'forwards' })
  if (clock) clock.onfinish = () => (auto ? go(at + 1, 1) : sync())
  sync()
}
function sync() {
  const still = paused || holds.has('hidden') || holds.has('away')
  const wait = still || (auto && holds.size > 0)
  if (clock && clock.playState !== 'finished') wait ? clock.pause() : clock.play()
  show.classList.toggle('hold', still) // stops what moves inside the panels
  show.classList.toggle('auto', auto)
  const running = !paused && (auto || (clock && clock.playState !== 'finished'))
  toggle.classList.toggle('stopped', !running)
  toggle.setAttribute('aria-label', running ? 'Pause the slideshow' : 'Play the slideshow')
}
function go(n, dir = Math.sign(n - at)) {
  n = (n + panels.length) % panels.length
  if (n === at) return
  fetchStills()
  const from = panels[at], to = panels[n]
  moving.forEach(m => m.cancel())
  moving = []
  panels.forEach(p => p !== from && p.classList.remove('live'))
  void to.offsetWidth // so that a panel's own little film starts again from the beginning
  at = n
  mark()
  if (!calm.matches) {
    const away = d => ({ transform: `translateX(${d * 106}%) scale(.88) rotateY(${d * -16}deg)`, opacity: .35 })
    const still = { transform: 'none', opacity: 1 }
    moving = [from.animate([still, away(-dir)], MOVE), to.animate([away(dir), still], MOVE)]
    moving[0].onfinish = () => from.classList.remove('live')
  } else from.classList.remove('live')
  start()
}
// Any use of the showcase ends the automatic show for good. Only the play button starts it again.
function stop() {
  if (!auto) return
  auto = false
  if (panels[at].id === 'show-text') clock?.finish()
  sync()
}

tabs.forEach((t, i) => t.addEventListener('click', e => { e.preventDefault(); stop(); paused = false; go(i); sync() }))
show.querySelector('.tabs').addEventListener('keydown', e => {
  const n = { ArrowRight: at + 1, ArrowLeft: at - 1, Home: 0, End: panels.length - 1 }[e.key]
  if (n === undefined) { if (e.key === ' ') { e.preventDefault(); e.target.click() } return }
  e.preventDefault()
  stop(); paused = false
  go(n, e.key === 'ArrowRight' ? 1 : e.key === 'ArrowLeft' ? -1 : undefined)
  tabs[at].focus()
  sync()
})
toggle.addEventListener('click', () => {
  if (toggle.classList.contains('stopped')) {
    auto = true; paused = false
    if (clock?.playState === 'finished') go(at + 1, 1)
  } else paused = true
  sync()
})
for (const type of ['pointerdown', 'keydown']) show.addEventListener(type, e => { if (!e.target.closest('.toggle')) stop() })

let touch = null
stage.addEventListener('touchstart', e => { touch = e.touches.length === 1 ? e.touches[0] : null }, { passive: true })
stage.addEventListener('touchend', e => {
  if (!touch) return
  const x = e.changedTouches[0].clientX - touch.clientX, y = e.changedTouches[0].clientY - touch.clientY
  touch = null
  if (Math.abs(x) > 45 && Math.abs(x) > Math.abs(y) * 1.5) { stop(); paused = false; go(at - Math.sign(x), -Math.sign(x)); sync() }
}, { passive: true })

const hold = (why, on) => { holds[on ? 'add' : 'delete'](why); sync() }
show.addEventListener('pointerenter', e => e.pointerType === 'mouse' && hold('hover', true))
show.addEventListener('pointerleave', () => hold('hover', false))
show.addEventListener('focusin', e => hold('focus', e.target.matches(':focus-visible') && e.target !== toggle))
show.addEventListener('focusout', () => hold('focus', false))
document.addEventListener('visibilitychange', () => hold('hidden', document.hidden))
new IntersectionObserver(([e]) => hold('away', !e.isIntersecting), { threshold: .3 }).observe(stage)
calm.addEventListener('change', () => { if (calm.matches) { auto = false; clock?.cancel(); clock = null } sync() })
