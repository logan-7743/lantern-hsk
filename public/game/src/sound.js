// Spoken lines are mp3s. Hits, bells and crickets are made on the spot with Web Audio.
// One player for every line: an iPhone only lets a player talk on its own after a tap has started it once.
const player = new Audio(), HUSH = 'data:audio/wav;base64,UklGRiQAAABXQVZFZm10IBAAAAABAAEAQB8AAEAfAAABAAgAZGF0YQAAAAA='
let ctx, out, on = true, finish = null, freed = false, speaking = 0
const AC = window.AudioContext || window.webkitAudioContext
export function unlock() { if (!ctx) { setTimeout(beat); ctx = new AC(); out = ctx.createGain(); out.gain.value = on ? .7 : 0; out.connect(ctx.destination) } ctx.resume(); if (!freed && !finish) { freed = true; player.src = HUSH; player.play().catch(() => {}) } }
export function setSound(v) { on = v; if (out) out.gain.value = v ? .7 : 0; player.muted = !v }
export function stopVoice() { if (finish) { player.pause(); finish() } }

// Resolves when the line ends, or if it can't play, so the fight never hangs on a missing file.
export function voice(id) {
  stopVoice(); speaking = Date.now() + 1500
  player.muted = !on; player.src = `assets/voice/${id}.mp3`
  let timer
  const ended = new Promise(done => {
    finish = () => { finish = null; clearTimeout(timer); player.onended = player.onerror = null; done() }
    player.onended = player.onerror = finish; timer = setTimeout(finish, 8000)
  }), mine = finish
  // `started` is true once sound is really coming out, so the punches are timed from what you hear.
  ended.started = new Promise(ok => { player.play().then(() => ok(true), () => { ok(false); if (finish === mine) mine() }); setTimeout(() => ok(false), 1500) })
  return ended
}
function tone(freq, to, dur, gain, type = 'sine', at = 0) {
  if (!ctx) return
  const t = ctx.currentTime + at, o = ctx.createOscillator(), g = ctx.createGain()
  o.type = type; o.frequency.setValueAtTime(freq, t); o.frequency.exponentialRampToValueAtTime(to, t + dur)
  g.gain.setValueAtTime(gain, t); g.gain.exponentialRampToValueAtTime(.001, t + dur); o.connect(g).connect(out); o.start(t); o.stop(t + dur)
}
function noise(dur, gain, cut) {
  if (!ctx) return
  const n = ctx.sampleRate * dur | 0, b = ctx.createBuffer(1, n, ctx.sampleRate), d = b.getChannelData(0)
  for (let i = 0; i < n; i++) d[i] = (Math.random() * 2 - 1) * (1 - i / n) ** 3
  const s = ctx.createBufferSource(), f = ctx.createBiquadFilter(), g = ctx.createGain()
  s.buffer = b; f.type = 'lowpass'; f.frequency.value = cut; g.gain.value = gain; s.connect(f).connect(g).connect(out); s.start()
}
export const sfx = {
  punch: p => { tone(170, 38, .28, p); noise(.16, p, 2600) },
  clang: () => { for (const f of [523, 1187, 1871, 2743]) tone(f, f * .985, 1.1, .16, 'triangle') },
  bell: () => { for (const f of [880, 2217, 3010]) tone(f, f, 1.2, .16) },
  block: () => { noise(.09, .7, 900); tone(240, 120, .12, .5, 'triangle') },
  step: () => { sfx.thud(.35); setTimeout(() => sfx.thud(.25), 170) },
  slurp: () => { for (let i = 0; i < 4; i++) setTimeout(() => noise(.22, .25, 1800 + i * 500), i * 190) },
  thud: p => { tone(110, 45, .2, p); noise(.09, p * .8, 1400) },
  coin: () => { tone(988, 988, .08, .18, 'square'); tone(1319, 1319, .25, .18, 'square', .08) },
  up: () => [523, 659, 784, 1047].forEach((f, i) => tone(f, f, .18, .14, 'triangle', i * .08)),
  rip: () => { noise(.35, .8, 7000); setTimeout(() => noise(.2, .6, 9000), 130) },
  tick: () => tone(1300, 900, .04, .22, 'square'),
  dud: () => tone(230, 95, .5, .25, 'sawtooth'),
  crickets: () => { for (let i = 0; i < 9; i++) tone(4300, 4200, .05, .12, 'sine', (i % 3) * .07 + Math.floor(i / 3) * .32) },
}

// ---- music: a small drum machine. Quiet, and quieter still while someone is talking.
let song = null, playing = true, step = 0, at = 0
const HZ = n => 55 * 2 ** (n / 12)
// bass and lead are semitones above A, one per eighth note; drums: k kick, s snare, h hat. The leads stay on a pentatonic scale.
const SONGS = {
  town: { bpm: 84, bass: [0, , , 0, , , 7, , 5, , , 5, , , 3, ,], lead: [24, , 27, , 31, , 29, , , 27, , 24, , , 22, ,], drums: 'k.h.s.h.k.k.s.h.' },
  fight: { bpm: 138, bass: [0, 0, , 0, 0, , 3, , 0, 0, , 0, 5, , 3, ,], lead: [, , , , 24, , 22, , , , , , 27, , 24, ,], drums: 'k.hks.h.k.hks.hh' },
  gym: { bpm: 112, bass: [0, , 0, , 3, , 0, , 0, , 0, , 7, , 5, ,], lead: [], drums: 'k.h.s.h.k.h.s.hh' },
  mountain: { bpm: 66, bass: [0, , , , , , , , 5, , , , , , , ,], lead: [24, , , 27, , 29, , , 31, , , 29, , 27, , ,], drums: '................' },
}
export const music = name => { if (song !== name) { song = name; step = 0; at = 0 } }
export const setMusic = v => { playing = v }
function beat() {
  setTimeout(beat, 60)
  const s = SONGS[song]
  if (!s || !playing || !ctx || document.hidden) { at = 0; return }
  if (at < ctx.currentTime) at = ctx.currentTime + .05
  const vol = Date.now() < speaking ? .35 : 1
  while (at < ctx.currentTime + .15) {
    const i = step++ % 16, t = at - ctx.currentTime, d = s.drums[i]
    if (s.bass[i] != null) tone(HZ(s.bass[i]), HZ(s.bass[i]), .34, .16 * vol, 'triangle', t)
    if (s.lead[i] != null) tone(HZ(s.lead[i]), HZ(s.lead[i]), .5, .045 * vol, 'triangle', t)
    if (d === 'k') tone(120, 42, .16, .3 * vol, 'sine', t)
    if (d === 's') tone(210, 120, .09, .09 * vol, 'square', t)
    if (d === 'h') tone(7200, 6800, .025, .025 * vol, 'square', t)
    at += 30 / s.bpm
  }
}
