import { shuffle } from './util'

const MARKS = { a: 'āáǎà', e: 'ēéěè', i: 'īíǐì', o: 'ōóǒò', u: 'ūúǔù', ü: 'ǖǘǚǜ' }
const LOOKUP = {}
for (const [base, s] of Object.entries(MARKS)) [...s].forEach((c, t) => (LOOKUP[c] = { base, t }))

// "xínglixiāng" -> "xinglixiang"; accepts v for ü, ignores spaces/tone numbers.
export function stripTones(s) {
  return s.normalize('NFD').replace(/[̀-ͯ]/g, '').toLowerCase().replace(/v/g, 'u').replace(/[^a-z]/g, '')
}

// Plausible wrong-tone versions of a pinyin string (for "pick the right tones" exercises).
export function toneVariants(p, n = 3) {
  const chars = [...p]
  const marked = chars.map((c, i) => (LOOKUP[c] ? i : -1)).filter(i => i >= 0)
  const out = new Set()
  if (!marked.length) return []
  for (let tries = 0; out.size < n && tries < 200; tries++) {
    const c = [...chars]
    const k = 1 + Math.floor(Math.random() * Math.min(2, marked.length))
    shuffle(marked).slice(0, k).forEach(idx => {
      const { base, t } = LOOKUP[c[idx]]
      let nt
      do nt = Math.floor(Math.random() * 5); while (nt === t)
      c[idx] = nt === 4 ? base : MARKS[base][nt] // 4 = neutral tone
    })
    const v = c.join('')
    if (v !== p) out.add(v)
  }
  return [...out]
}
