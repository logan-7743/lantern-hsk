// Azure visemes -> VRM mouth expressions (aa ih ou ee oh), with anticipation, cross-fading and attack/release smoothing.
// Azure's 22 viseme ids (shared by en-US and zh-CN): https://learn.microsoft.com/azure/ai-services/speech-service/how-to-speech-synthesis-viseme
const V = (aa = 0, ih = 0, ou = 0, ee = 0, oh = 0) => ({ aa, ih, ou, ee, oh })
export const VISEME_TO_VRM = [
  V(),                      // 0  silence
  V(0.55, 0.15, 0, 0.1),    // 1  æ ə ʌ
  V(0.95),                  // 2  ɑ (a)
  V(0.25, 0, 0.1, 0, 0.75), // 3  ɔ
  V(0.2, 0.1, 0, 0.6),      // 4  ɛ ʊ (e)
  V(0.2, 0, 0.3, 0.35),     // 5  ɝ (er)
  V(0.05, 0.75, 0, 0.3),    // 6  j i ɪ (i, y)
  V(0, 0, 0.9, 0, 0.1),     // 7  w u (u, w)
  V(0.1, 0, 0.15, 0, 0.85), // 8  o
  V(0.6, 0, 0.35, 0, 0.1),  // 9  aʊ (ao)
  V(0, 0.25, 0, 0, 0.65),   // 10 ɔɪ
  V(0.7, 0.3),              // 11 aɪ (ai)
  V(0.4, 0.1),              // 12 h
  V(0.1, 0, 0.45, 0.1),     // 13 ɹ (r)
  V(0.3, 0.25),             // 14 l
  V(0.05, 0.5, 0, 0.25),    // 15 s z (s, c, z)
  V(0.05, 0.1, 0.45, 0.2),  // 16 ʃ tʃ dʒ ʒ (sh, ch, zh, x, q, j)
  V(0.15, 0.3),             // 17 ð
  V(0.05, 0.3),             // 18 f v
  V(0.25, 0.3),             // 19 d t n θ
  V(0.35, 0.2),             // 20 k g ŋ
  V(),                      // 21 p b m (closed)
]
const KEYS = ['aa', 'ih', 'ou', 'ee', 'oh']
const LEAD = 0.045    // mouths move slightly before the sound
const FADE = 0.06     // cross-fade into the next viseme over its last 60 ms

// Raw target weights for time t (seconds into the clip): the current viseme, blending toward the next one.
export function visemeTarget(visemes, t, out = V()) {
  for (const k of KEYS) out[k] = 0
  if (!visemes?.length) return out
  const tt = t + LEAD
  let lo = 0, hi = visemes.length - 1, i = -1
  while (lo <= hi) { const m = (lo + hi) >> 1; if (visemes[m][0] <= tt) { i = m; lo = m + 1 } else hi = m - 1 }
  if (i < 0) return out
  const cur = VISEME_TO_VRM[visemes[i][1]] || VISEME_TO_VRM[0]
  const nx = visemes[i + 1]
  let f = 0
  if (nx) { const left = nx[0] - tt; if (left < FADE) f = 1 - left / FADE }
  const nxt = nx ? VISEME_TO_VRM[nx[1]] || VISEME_TO_VRM[0] : VISEME_TO_VRM[0]
  for (const k of KEYS) out[k] = cur[k] * (1 - f) + nxt[k] * f
  return out
}

// Per-character smoothed mouth. update(dt, target|null, gain) -> weights to set on the VRM.
export function createMouth() {
  const w = V(), tgt = V()
  return {
    weights: w,
    update(dt, visemes, t, gain = 1) {
      if (visemes) visemeTarget(visemes, t, tgt)
      else for (const k of KEYS) tgt[k] = 0
      for (const k of KEYS) {
        const goal = tgt[k] * gain
        const rate = goal > w[k] ? 28 : 16 // fast attack, softer release
        w[k] += (goal - w[k]) * (1 - Math.exp(-rate * dt))
      }
      return w
    },
  }
}
export const MOUTH_KEYS = KEYS
