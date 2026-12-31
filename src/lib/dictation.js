// "Watch with dictation": which lines of an episode are asked, when playback stops, what stays hidden, and the score.
// No browser code here, so all of it can be tested. The player part is src/components/TheaterDictation.jsx.
import { accuracyOf, dictated, percent } from './score'
import { diffZh } from './transcribe'

// ---------- grading ----------
// Only Chinese characters count: names and words in Latin letters (Rex, GFC, Ummm) and punctuation are shown but not asked.
// Numbers count as they are read (30 = 三十), and 他/她/它 count as the same, because nobody can hear the difference.
const HAN = /\p{Script=Han}/u, D = '零一二三四五六七八九'
export function readNumber(s) {
  if (s.length > 4 || (s.length > 1 && s[0] === '0')) return [...s].map(c => D[c]).join('')
  const n = +s
  if (n < 10) return D[n]
  let out = '', gap = false
  for (const [size, name] of [[1000, '千'], [100, '百'], [10, '十'], [1, '']]) {
    const d = Math.floor(n / size) % 10
    if (!d) { gap = !!out; continue }
    out += (gap ? '零' : '') + (size === 10 && d === 1 && !out ? '' : D[d]) + name
    gap = false
  }
  return out
}
// The text in pieces: { src: as written, t: the characters it is graded on ('' = not asked) }
export const pieces = text => (String(text || '').match(/\d+|[^\d]/gu) || []).map(src => ({ src, t: /^\d/.test(src) ? readNumber(src) : HAN.test(src) ? src : '' }))
const spoken = text => pieces(text).map(p => p.t).join('')
const same = s => s.replace(/[她它]/g, '他').replace(/〇/g, '零')

// diffZh's result, plus `line`: the line as written, with ok on every piece, and `points`: what it is worth (lib/score.js).
export function gradeLine(zh, input) {
  const want = spoken(zh), typed = spoken(input)
  const diff = diffZh(same(want), same(typed))
  const back = (marks, text) => [...text].map((c, i) => ({ c, ok: marks[i].ok }))
  const target = back(diff.target, want)
  let at = 0
  const line = pieces(zh).map(({ src, t }) => { const n = [...t].length, ok = target.slice(at, at + n).every(x => x.ok); at += n; return { c: src, ok } })
  const points = dictated(diff)
  return { ...diff, target, input: back(diff.input, typed), line, points, score: accuracyOf([points]) }
}

// ---------- which lines ----------
export const MIN_CHARS = 2
// Not asked: lines spoken in English (en_audio), lines that are only written on the screen or that the picture gives away
// (ask: false in the subtitle file), and lines with next to no Chinese in them.
export const canAsk = cue => !!cue && !cue.en_audio && cue.ask !== false && [...spoken(cue.zh)].length >= MIN_CHARS

// Where to stop after a line: just after it ends, but always before the next one starts.
export function stopAt(cues, k) {
  const next = cues[k + 1]
  return Math.max(cues[k].start + 0.1, Math.min(cues[k].end + 0.08, next ? next.start - 0.06 : Infinity))
}
// Where to play a line from: a little early, but not inside the line before it.
export const startOf = (cues, k) => Math.max(0, cues[k].start - 0.15, k ? Math.min(cues[k - 1].end, cues[k].start) : 0)

// ---------- state ----------
// line: the line that is asked next (or now); -1 when none are left.
// phase: watch (playing towards it) | answer (stopped, waiting) | result (answered)
// res: { [line]: points | 'skip' }
export const OFF = { on: false, line: -1, phase: 'watch', res: {} }
const nextFrom = (cues, k, res) => { for (let i = Math.max(0, k); i < cues.length; i++) if (canAsk(cues[i]) && !res[i]) return i; return -1 }
const firstEndingAfter = (cues, t) => { const k = cues.findIndex(c => c.end > t + 0.1); return k < 0 ? cues.length : k }

export function dictate(s, a) {
  const go = (k, res = s.res) => ({ ...s, res, line: nextFrom(a.cues, k, res), phase: 'watch' })
  switch (a.type) {
    case 'on': { // from the next line: the one being spoken has already been seen
      const k = a.cues.findIndex(c => c.start > a.t)
      return { ...go(k < 0 ? a.cues.length : k), on: true }
    }
    case 'off': return { ...s, on: false, line: -1, phase: 'watch' }
    case 'reach': return s.on && s.phase === 'watch' && s.line >= 0 ? { ...s, phase: 'answer' } : s
    case 'answer': return s.phase === 'answer' ? { ...s, phase: 'result', res: { ...s.res, [s.line]: a.points } } : s
    case 'skip': return s.phase === 'answer' ? go(s.line + 1, { ...s.res, [s.line]: 'skip' }) : s
    case 'next': return s.phase === 'result' ? go(s.line + 1) : s
    case 'seek': { // a: { k } jumped to a line, or { t } moved to a time. Skipped lines from there on can be tried again.
      if (!s.on) return s
      const k = a.k ?? firstEndingAfter(a.cues, a.t)
      return go(k, Object.fromEntries(Object.entries(s.res).filter(([i, r]) => r !== 'skip' || +i < k)))
    }
    case 'restart': return s.on ? go(0, {}) : { ...s, res: {} }
    default: return s
  }
}

// Is this line's text kept out of sight? Everything still to be asked is, in the captions and in the transcript.
export const isHidden = (s, cues, k) => s.on && s.line >= 0 && k >= s.line && !s.res[k] && canAsk(cues[k])

// Share of characters caught over the lines attempted ("I don't know" is an attempt, a skipped line is not).
export function dictationScore(res) {
  const l = Object.values(res).filter(r => r !== 'skip')
  return { lines: l.length, pct: l.length ? percent(accuracyOf(l)) : null }
}
