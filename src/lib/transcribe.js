// Full-sentence dictation ("transcribe"): compare what the learner typed with what was said.
// Grading is character-level (LCS alignment), so you see exactly which words were missed, not just right/wrong.
import { UNIQUE_WORDS } from '../data/index'
import { normalizeZh } from './listen'

const strip = s => normalizeZh(s || '').replace(/[^\p{Script=Han}0-9a-zA-Z]/gu, '')

// Align target and input. Returns per-character marks for both sides plus a capture score.
// 他/她/它 count as the same character: nobody can hear the difference.
const sound = c => ('她它'.includes(c) ? '他' : c)
export function diffZh(target, input) {
  const a = [...strip(target)], b = [...strip(input)]
  const n = a.length, m = b.length
  const L = Array.from({ length: n + 1 }, () => new Uint16Array(m + 1))
  for (let i = n - 1; i >= 0; i--) for (let j = m - 1; j >= 0; j--)
    L[i][j] = sound(a[i]) === sound(b[j]) ? L[i + 1][j + 1] + 1 : Math.max(L[i + 1][j], L[i][j + 1])
  const tOk = new Array(n).fill(false), iOk = new Array(m).fill(false)
  for (let i = 0, j = 0; i < n && j < m;) {
    if (sound(a[i]) === sound(b[j])) { tOk[i] = iOk[j] = true; i++; j++ }
    else if (L[i + 1][j] >= L[i][j + 1]) i++
    else j++
  }
  const hit = tOk.filter(Boolean).length
  const extra = m - iOk.filter(Boolean).length
  return {
    target: a.map((c, i) => ({ c, ok: tOk[i] })),
    input: b.map((c, j) => ({ c, ok: iOk[j] })),
    score: n ? hit / n : 0,
    exact: hit === n && extra === 0,
    hit, total: n, extra,
  }
}

// The course words in a line of text.
export const courseWords = text => [...new Set(wordsHeard(diffZh(text, text)).map(x => x.word.h))]

// Mark the target text with spans for runs of missed characters so feedback reads as words, not letters.
export function runs(marks) {
  const out = []
  for (const m of marks) {
    const last = out[out.length - 1]
    if (last && last.ok === m.ok) last.t += m.c
    else out.push({ t: m.c, ok: m.ok })
  }
  return out
}

// Course words (2+ characters) that appear in a sentence (longest match first), with whether each was fully heard.
const BY_H = new Map(UNIQUE_WORDS.map(w => [w.h, w]))
const MAXLEN = Math.max(...UNIQUE_WORDS.map(w => [...w.h].length))
export function wordsHeard(diff) {
  const chars = diff.target
  const found = []
  for (let i = 0; i < chars.length;) {
    let hitLen = 0
    for (let len = Math.min(MAXLEN, chars.length - i); len >= 2; len--) {
      const h = chars.slice(i, i + len).map(x => x.c).join('')
      if (BY_H.has(h)) { // single characters are too ambiguous to credit, so len starts at 2
        found.push({ word: BY_H.get(h), ok: chars.slice(i, i + len).every(x => x.ok) })
        hitLen = len
        break
      }
    }
    i += hitLen || 1
  }
  return found
}
