import { WORD_BY_ID } from '../data/index'
import { DUNNO, RIGHT, WRONG, addAnswer, entryOf } from './answers'
import { addActivity, recordAnswer } from './store'

// The game (public/game) is its own page on the same site. It leaves graded words here, and the app feeds them to the
// review schedule, so training counts like flash cards. An item: { w: word, kind, t: when, k: skill }.
export const GAME_KEY = 'zp-answers'
const GRADE = { crit: 3, weak: 2 } // right but without its tones = Hard; anything else = Again

export function takeGameAnswers() {
  try { const got = JSON.parse(localStorage.getItem(GAME_KEY)); localStorage.removeItem(GAME_KEY); return Array.isArray(got) ? got : [] } catch { return [] }
}
export function addGameAnswers(state, got, dev) {
  let s = state, n = 0, right = 0
  for (const { w, kind, t, k } of got) {
    // Skip words the course doesn't have, and anything the schedule already knows or has moved past.
    if (!WORD_BY_ID[w] || !(t > (s.words[w]?.last ?? 0))) continue
    const g = GRADE[kind] || 1
    s = recordAnswer(s, w, g > 1, { grade: g, skill: k, at: t })
    s = addAnswer(s, entryOf({ s: 'game', k, q: w, o: kind === 'slow' ? DUNNO : g > 1 ? RIGHT : WRONG, l: WORD_BY_ID[w].level }, dev, t))
    n++; if (g > 1) right++
  }
  // XP like flash cards: one for every two words.
  return n ? addActivity(s, Math.ceil(n / 2), { kind: 'game', label: `Game · ${n} word${n > 1 ? 's' : ''}`, n, acc: right / n }) : s
}
