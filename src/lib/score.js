// How well a session went. Each graded item is { got, of, chars? }: 0 or 1 out of 1, or, for dictation, the characters caught
// out of those spoken. A wrong character costs one, not two (missed and extra); only typing more than was said costs extra.
// `chars` marks a dictated line.
export const dictated = d => ({ got: Math.max(0, d.hit - Math.max(0, d.extra - (d.total - d.hit))), of: d.total, chars: true })

// 0 to 1. When everything was dictation, long lines weigh more than short ones: it is the share of all characters caught.
// Mixed with other questions, every question weighs the same and a dictated line can earn part of its point.
export function accuracyOf(items) {
  const list = Object.values(items).filter(x => x.of > 0)
  if (!list.length) return 1
  if (list.every(x => x.chars)) return list.reduce((a, x) => a + x.got, 0) / list.reduce((a, x) => a + x.of, 0)
  return list.reduce((a, x) => a + x.got / x.of, 0) / list.length
}
// Going over a line again can only raise the score.
export const better = (a, b) => (a && a.got / a.of > b.got / b.of ? a : b)
export const missedIn = items => Object.entries(items).filter(([, x]) => x.got < x.of).map(([k]) => k)
// Never shows 100% unless everything was right.
export const percent = x => (x < 1 ? Math.min(99, Math.round(x * 100)) : 100)
