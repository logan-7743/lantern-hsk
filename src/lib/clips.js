// "What did they say?": cuts timed subtitles of real videos into short lines worth asking about, and picks a session.
// No browser code here, so it is easy to test. Cues: { start, end, zh, en, tokens: [{ t, p?, e?, hsk? }] }, sorted by time.
import { shuffle } from './util'

export const MIN = 2, MAX = 7 // seconds
const CHARS = [5, 24], FAST = 7.5 // characters in a line; characters per second beyond which it is a blur
export const hanOf = s => [...(s || '')].filter(c => /\p{Script=Han}/u.test(c)).join('')

// Not speech, or can't be typed fairly: other scripts, digits, brackets (notes such as "off screen"), speaker labels, music.
const unusable = c => !c.en || !hanOf(c.zh) || /[\p{Script=Latin}\p{Nd}()（）【】\[\]：:♪♫*]/u.test(c.zh) || c.end - c.start < 0.3 || c.end - c.start > MAX
const ENDS = /[。！？…!?]$/, EN_ENDS = /[.!?…]["”’)]?$/
const DANGLING = /(的时候|的话|因为|所以|如果|但是?|而且|然后|就是|或者|以及|把|被|和|跟|在|给)$/ // more must follow
const LINK = /^(但|所以|然后|因为|而且|如果|可是|不过|其实|虽然|那么|接下来)/
// Subtitles rarely have Chinese punctuation, so where a thought ends has to be worked out. How sure are we that one ends
// between cue a and cue b? 2: the punctuation says so (Chinese, or the translation's). 1: a pause, or b opens with a linking word.
function edge(a, b, punctuated) {
  if (!a || !b) return 2
  const gap = b.start - a.end
  if (gap < -0.05) return -1 // two people at once
  if (ENDS.test(a.zh) || EN_ENDS.test(a.en) || gap > 1.2) return 2
  return !punctuated && (gap >= 0.3 || LINK.test(b.zh)) ? 1 : 0
}

// Every line in one video that can be asked about. They never overlap each other.
export function segments(video, cues) {
  const punctuated = cues.filter(c => ENDS.test(c.zh) || EN_ENDS.test(c.en || '')).length > cues.length * 0.15
  const out = []
  let run = [] // cues since the last place a thought ended
  const close = (next, sure) => {
    if (run.length) {
      const a = run[0], z = run[run.length - 1], secs = z.end - a.start
      const zh = run.map(c => c.zh.trim()).join(' '), n = hanOf(zh).length
      if (!run.some(c => c.bad) && secs >= MIN && secs <= MAX && n >= CHARS[0] && n <= CHARS[1] && n / secs <= FAST && !DANGLING.test(zh)) {
        out.push({
          id: `${video.id}@${a.start}`, video, whole: a.sure && sure, start: a.start, end: z.end, zh, en: run.map(c => c.en.trim()).join(' '), tokens: run.flatMap(c => c.tokens || []),
          // whole: the punctuation says it starts and ends here, not only a pause. Play a little of the silence on each side, never the neighbouring line.
          from: Math.max(0, a.start - Math.min(0.3, Math.max(0, a.start - (a.prev ?? 0)))), to: z.end + Math.min(0.4, Math.max(0, (next?.start ?? z.end + 1) - z.end)),
        })
      }
    }
    run = []
  }
  cues.forEach((c, i) => {
    const prev = cues[i - 1], e = i ? edge(prev, c, punctuated) : 2
    const overlap = e < 0
    if (overlap && run.length) run[run.length - 1] = { ...run[run.length - 1], bad: true }
    // A short complete thought ("Really?") may be joined by the next one if they follow each other closely.
    const secs = run.length ? prev.end - run[0].start : 0
    if (e >= 1 && !(secs < MIN && c.start - prev?.end < 0.6 && c.end - run[0]?.start <= MAX)) close(c, e === 2)
    run.push({ ...c, prev: prev?.end, sure: e === 2, bad: overlap || unusable(c) })
  })
  close(null, true)
  return out
}

// 0 = nothing alike, 1 = the same characters in the same order.
export function alike(x, y) {
  const a = [...hanOf(x)], b = [...hanOf(y)]
  let row = new Array(b.length + 1).fill(0)
  for (const c of a) { const next = [0]; b.forEach((d, j) => next.push(c === d ? row[j] + 1 : Math.max(row[j + 1], next[j]))); row = next }
  return row[b.length] / Math.max(1, a.length, b.length)
}

// Three wrong answers: other real lines of about the same length, from the same video when possible, none close to another.
export function distractors(seg, pool, n = 3) {
  const len = hanOf(seg.zh).length, picked = []
  const near = x => Math.abs(hanOf(x.zh).length - len) <= Math.max(2, len * 0.35)
  for (const from of [shuffle(pool.filter(x => x.video.id === seg.video.id)), shuffle(pool.filter(x => x.video.id !== seg.video.id))])
    for (const x of from) {
      if (picked.length === n) return picked
      if (x.id !== seg.id && near(x) && [seg, ...picked].every(y => alike(x.zh, y.zh) < 0.5)) picked.push(x)
    }
  return picked
}

// How well a line suits this learner; higher is better. Mostly the share of it they should know, then how fast it is spoken.
export function suits(seg, { level = 4, missed = new Set(), heard = new Set() } = {}) {
  const words = seg.tokens.filter(t => t.p), chars = ts => ts.reduce((n, t) => n + hanOf(t.t).length, 0)
  const known = chars(words.filter(t => t.hsk && t.hsk <= level)) / Math.max(1, chars(words))
  const speed = hanOf(seg.zh).length / (seg.end - seg.start)
  const pace = 3.5 + level * 0.4 // about 5 characters a second at HSK 4
  return known * 3 - Math.max(0, speed - pace) * 0.5 - Math.max(0, hanOf(seg.zh).length - (level + 1) * 3) * 0.08
    + (words.some(t => missed.has(t.t)) ? 0.6 : 0) - (heard.has(seg.zh) ? 4 : 0) - (seg.whole ? 0 : 0.7)
}

// A session: `n` questions, a few in a row from each video so it is not reloaded every time, plus spare ones for videos that won't play.
export function buildClips(pool, { n = 8, perVideo = 3, ...who } = {}) {
  const ranked = pool.map(seg => ({ seg, s: suits(seg, who) + Math.random() * 0.8 })).sort((a, b) => b.s - a.s)
  const all = [], count = {}
  for (const { seg } of ranked) {
    if ((count[seg.video.id] || 0) >= perVideo) continue
    const wrong = distractors(seg, pool)
    if (wrong.length < 3) continue
    count[seg.video.id] = (count[seg.video.id] || 0) + 1
    all.push({ ...seg, key: seg.id, options: shuffle([seg, ...wrong]).map(x => x.zh) })
  }
  const order = [...new Set(all.slice(0, n).map(q => q.video.id))]
  return { questions: all.slice(0, n).sort((a, b) => order.indexOf(a.video.id) - order.indexOf(b.video.id) || a.start - b.start), spare: all.slice(n) }
}
