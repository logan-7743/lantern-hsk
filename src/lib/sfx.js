// Tiny synthesized sound effects (no audio files).
let ctx = null
let enabled = true
export const setSfx = on => { enabled = on }
function tone(freq, start, dur, type = 'sine', gain = 0.12) {
  ctx ||= new (window.AudioContext || window.webkitAudioContext)()
  const t0 = ctx.currentTime + start
  const o = ctx.createOscillator(), g = ctx.createGain()
  o.type = type; o.frequency.setValueAtTime(freq, t0)
  g.gain.setValueAtTime(0, t0)
  g.gain.linearRampToValueAtTime(gain, t0 + 0.015)
  g.gain.exponentialRampToValueAtTime(0.0001, t0 + dur)
  o.connect(g).connect(ctx.destination)
  o.start(t0); o.stop(t0 + dur + 0.05)
}
export const sfx = {
  correct() { if (!enabled) return; tone(660, 0, 0.12); tone(990, 0.08, 0.22) },
  wrong() { if (!enabled) return; tone(220, 0, 0.18, 'triangle', 0.14); tone(185, 0.1, 0.25, 'triangle', 0.12) },
  tap() { if (!enabled) return; tone(520, 0, 0.05, 'sine', 0.05) },
  complete() { if (!enabled) return; [523, 659, 784, 1047].forEach((f, i) => tone(f, i * 0.09, 0.35, 'sine', 0.1)) },
  combo() { if (!enabled) return; tone(880, 0, 0.08); tone(1175, 0.06, 0.08); tone(1568, 0.12, 0.2) },
}
