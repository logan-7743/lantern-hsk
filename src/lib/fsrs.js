// FSRS-5 spaced-repetition scheduler (the algorithm modern Anki uses), with its published default parameters.
// One scheduler for the whole app: lessons, dictation, Smart review, flashcards and custom decks all feed it.
//
// A card's memory is two numbers:
//   s (stability):  days until recall probability falls to 90%
//   d (difficulty): 1 (easy) .. 10 (hard)
// Grades: 1 Again, 2 Hard, 3 Good, 4 Easy.

const W = [0.40255, 1.18385, 3.173, 15.69105, 7.1949, 0.5345, 1.4604, 0.0046, 1.54575, 0.1192,
  1.01925, 1.9395, 0.11, 0.29605, 2.2698, 0.2315, 2.9898, 0.51655, 0.6621]
const DECAY = -0.5
const FACTOR = 19 / 81 // so that R(t = S) = 0.9
export const RETENTION = 0.9
const MAX_IVL = 365
const DAY = 864e5

const clampD = d => Math.min(10, Math.max(1, d))
const initS = g => Math.max(0.1, W[g - 1])
const initD = g => clampD(W[4] - Math.exp(W[5] * (g - 1)) + 1)

// Probability of recall after t days with stability s.
export const retrievability = (t, s) => Math.pow(1 + FACTOR * t / s, DECAY)

function nextD(d, g) {
  const delta = -W[6] * (g - 3)
  const d1 = d + delta * (10 - d) / 9 // linear damping: harder to move near the ends
  return clampD(W[7] * initD(4) + (1 - W[7]) * d1) // mean reversion
}
function recallS(d, s, r, g) {
  const hard = g === 2 ? W[15] : 1, easy = g === 4 ? W[16] : 1
  return s * (1 + Math.exp(W[8]) * (11 - d) * Math.pow(s, -W[9]) * (Math.exp(W[10] * (1 - r)) - 1) * hard * easy)
}
function forgetS(d, s, r) {
  return Math.min(s, W[11] * Math.pow(d, -W[12]) * (Math.pow(s + 1, W[13]) - 1) * Math.exp(W[14] * (1 - r)))
}
const shortTermS = (s, g) => s * Math.exp(W[17] * (g - 3 + W[18]))

// Days until the card should be seen again (whole days; 0 = later today).
export function intervalDays(s, g) {
  if (g === 1) return 0
  const ivl = s / FACTOR * (Math.pow(RETENTION, 1 / DECAY) - 1)
  return Math.min(MAX_IVL, Math.max(1, Math.round(ivl)))
}

// Apply one review. card: { s?, d?, last?, reps?, lapses? }. Returns the updated scheduling fields.
export function review(card, g, now = Date.now()) {
  const c = card || {}
  let s, d
  if (!c.s) {
    s = initS(g); d = initD(g)
  } else {
    const days = Math.max(0, (now - (c.last || now)) / DAY)
    const r = retrievability(days, c.s)
    d = nextD(c.d ?? 5, g)
    if (days < 1) s = shortTermS(c.s, g) // seen again the same day
    else s = g === 1 ? forgetS(c.d ?? 5, c.s, r) : recallS(c.d ?? 5, c.s, r, g)
  }
  s = Math.max(0.1, Math.min(s, 36500))
  const ivl = intervalDays(s, g)
  return {
    s: +s.toFixed(4), d: +d.toFixed(4), last: now,
    reps: (c.reps || 0) + 1, lapses: (c.lapses || 0) + (g === 1 && c.s ? 1 : 0),
    dueAt: g === 1 ? now + 10 * 60e3 : now + ivl * DAY, // Again: back in ~10 min
    due: new Date(now + ivl * DAY).toLocaleDateString('en-CA'),
    box: boxFor(s), // legacy 0–6 strength bucket some views still read
  }
}

// What each grade would do, for the flashcard buttons ("10m", "3d", "2mo").
export function preview(card, now = Date.now()) {
  return [1, 2, 3, 4].map(g => {
    const r = review(card, g, now)
    return g === 1 ? '10m' : fmtDays(Math.round((r.dueAt - now) / DAY))
  })
}
export function fmtDays(d) {
  if (d < 1) return 'today'
  if (d < 30) return `${d}d`
  if (d < 365) return `${Math.round(d / 30)}mo`
  return `${(d / 365).toFixed(1)}y`
}

// Stability -> the 0–6 strength bucket used by older views (Words strength dots, Progress "strong").
export function boxFor(s) {
  if (!s) return 0
  return s < 1 ? 0 : s < 3 ? 1 : s < 7 ? 2 : s < 14 ? 3 : s < 30 ? 4 : s < 90 ? 5 : 6
}

// Convert an old Leitner record (box/due) the first time it is touched, so history isn't lost.
const LEITNER_DAYS = [0.5, 1, 2, 4, 8, 16, 32]
export function migrate(w, now = Date.now()) {
  if (!w || w.s || w.box == null) return w
  const s = LEITNER_DAYS[w.box] || 0.5
  const ratio = (w.wrong || 0) / Math.max(1, (w.right || 0) + (w.wrong || 0))
  return { ...w, s, d: clampD(4 + ratio * 6), last: now - s * DAY, reps: (w.right || 0) + (w.wrong || 0), lapses: w.wrong || 0 }
}

export const isDue = (w, now = Date.now()) => !!w && (w.dueAt != null ? w.dueAt <= now : w.due <= new Date(now).toLocaleDateString('en-CA'))

// Grade an exercise answer the learner didn't rate themselves: wrong = Again; right = Good,
// or Hard when it took a long time, Easy when instant recognition.
export function gradeFrom(correct, { ms = null, skill = 'recog' } = {}) {
  if (!correct) return 1
  if (ms == null) return 3
  const fast = skill === 'recog' ? 1800 : null
  const slow = skill === 'recog' ? 8000 : skill === 'speak' ? Infinity : 25000
  if (fast && ms < fast) return 4
  if (ms > slow) return 2
  return 3
}
