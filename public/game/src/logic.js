// Pure rules: reading typed pinyin, judging an answer, damage and word order. No DOM, so node can test it.
const MARK = { '\u0304': 1, '\u0301': 2, '\u030c': 3, '\u0300': 4 }

// Tones typed for each syllable of `py`, or null when the letters are a different word. 0 = no tone given.
export function readTones(input, py) {
  const want = py.map(s => s.slice(0, -1)), tones = want.map(() => 0)
  let syl = 0, at = 0
  for (const c of input.normalize('NFD').toLowerCase()) {
    if (/[a-z]/.test(c)) {
      if (at === want[syl]?.length) { syl++; at = 0 }
      if (want[syl]?.[at] !== c) return null
      at++
    } else if (MARK[c]) tones[syl] = MARK[c]
    else if (/[1-5]/.test(c)) tones[syl] = +c
    else if (!/[\s'’-]/.test(c)) return null
  }
  return syl === want.length - 1 && at === want[syl].length ? tones : null
}
// 一 and 不 change tone in speech (yí dàn, yì míng, bú kàn), so either way of writing them counts.
const SPOKEN = { yi1: [2, 4], bu4: [2] }
const same = (tones, py) => py.every((s, i) => tones[i] === +s.at(-1) || (s.endsWith('5') && !tones[i]) || SPOKEN[s]?.includes(tones[i]))

// crit = right word and tones (or the characters); weak = right word, tones missing or off; trap = you said the other word; miss = no.
export function judge(line, raw) {
  const input = raw.trim()
  if (!input) return { kind: 'miss' }
  for (const [word, py] of [[line.word, line.py], ...(line.alts || [])]) {
    if (input.includes(word)) return { kind: 'crit', word }
    const t = readTones(input, py)
    if (t && same(t, py)) return { kind: 'crit', word }
  }
  if (line.trap) {
    if (input.includes(line.trap.word)) return { kind: 'trap' }
    const t = readTones(input, line.trap.py)
    if (t && same(t, line.trap.py)) return { kind: 'trap' }
  }
  for (const [word, py] of [[line.word, line.py], ...(line.alts || [])]) {
    const t = readTones(input, py)
    if (t) return { kind: 'weak', word, why: t.some(Boolean) ? 'off' : 'none' }
  }
  return { kind: 'miss' }
}

export const MY_HP = 100, BLANK_PAGE = 14
const HIT = { safe: 8, savage: 16, combo: 40, audit: 18, secret: 45 }, HURT = { safe: 16, savage: 26, combo: 26, audit: 18, secret: 26 }
export const BLOCKED = 4, UNBLOCKED = 8, FINISHER_HURT = 22
export const damage = (how, kind, streak) => kind === 'crit' ? HIT[how] + Math.min(Math.max(streak - 1, 0), 3) : kind === 'weak' ? HIT[how] / 2 : 0
export const hurt = how => HURT[how]
// The combo meter, 0 to 100.
export const charge = (how, kind) => how === 'combo' ? -100 : kind === 'crit' ? (how === 'savage' ? 50 : 30) : kind === 'weak' ? 10 : -20

// Nine insults a fight. Ones you fumbled last time come first; after your first fight the rest are shuffled.
const sore = (t, trouble) => (trouble[t.safe.id] || 0) + (trouble[t.savage.id] || 0)
export function choose(taunts, trouble, veteran, rnd = Math.random) {
  const pool = [...taunts]
  if (veteran) for (let i = pool.length - 1; i > 0; i--) { const j = Math.floor(rnd() * (i + 1)); [pool[i], pool[j]] = [pool[j], pool[i]] }
  return pool.sort((a, b) => sore(b, trouble) - sore(a, trouble)).slice(0, 9)
}
// Punches after each insult, as strings to play back: one at a time in round 1, up to four by overtime. Some hide a shout that isn't a side.
const LENGTHS = [[1, 1], [1, 2], [2, 3], [3, 4]]
export const lengths = round => LENGTHS[Math.min(round, 4) - 1]
const any = (l, rnd) => l[Math.floor(rnd() * l.length)]
export function string(real, fakes, n, rnd = Math.random, trick = .5) {
  const out = Array.from({ length: n }, () => any(real, rnd))
  if (n > 2 && out.every(c => c === out[0])) out[n - 1] = any(real.filter(c => c !== out[0]), rnd) // 上，上，左 is fine; 上，上，上 is dull
  if (n > 1 && fakes.length && rnd() < trick) out[Math.floor(rnd() * n)] = any(fakes, rnd)
  return out
}
// Two words that differ in tone, and the order he says them in: one word in round 1, three by round 3. No pair twice.
export function readings(pairs, round, rnd = Math.random) {
  const pool = [...pairs]
  return [[1, 1], [1, 2], [2, 3], [3, 3]][Math.min(round, 4) - 1].map(n => {
    const p = pool.splice(Math.floor(rnd() * pool.length), 1)[0], options = rnd() < .5 ? p : [p[1], p[0]]
    return { options, said: string(options, [], n, rnd) }
  })
}
// The words on his clipboard when he arrives: your worst ones, from any fight.
export const file = (lines, trouble) => lines.filter(l => trouble[l.id] > 0).sort((a, b) => trouble[b.id] - trouble[a.id]).slice(0, 4)

// ---- memory. Each word has a strength s, in days until it fades, and a due time. mem holds what has changed since the bank was made.
const DAY = 864e5
export const seen = (w, mem) => !!mem[w.id] || w.s != null
// 0 to 100. Words never reviewed are guessed from their HSK level.
export const solid = (w, mem) => { const s = mem[w.id]?.s ?? w.s; return s != null ? Math.round(100 * s / (s + 8)) : { 3: 60, 4: 30 }[w.level] ?? 10 }
export const ready = (w, mem, now) => !seen(w, mem) || (mem[w.id]?.due ?? w.due ?? 0) <= now
export function remember(w, mem, kind, now) {
  const old = mem[w.id]?.s ?? w.s ?? null, was = ready(w, mem, now)
  if (kind === 'crit') {
    // Answering early proves little, so it changes nothing: he can't get strong on words that aren't due.
    if (!was) return mem[w.id] || { s: w.s, due: w.due }
    const s = old == null ? { 3: 4, 4: 2 }[w.level] ?? 1 : Math.min(180, Math.max(old, .5) * 2.3)
    return { s, due: now + s * DAY }
  }
  if (kind === 'weak') return was ? { s: old ?? .5, due: now + DAY / 2 } : mem[w.id] || { s: w.s, due: w.due }
  return { s: Math.max(.2, (old ?? 1) * .3), due: now + 10 * 6e4 }
}
// n words from a band of strength: due ones first (longest overdue), then new ones while today's allowance lasts, then warm-ups.
export function pick(bank, mem, { lo = 0, hi = 100, n, now, fresh = 99, only = () => true, rnd = Math.random }) {
  const rank = w => !ready(w, mem, now) ? 2 : seen(w, mem) ? 0 : 1, off = w => { const v = solid(w, mem); return Math.max(lo - v, v - hi, 0) }
  const all = bank.filter(only).map(w => ({ w, r: rank(w), off: off(w), due: mem[w.id]?.due ?? w.due ?? 0, x: rnd() }))
  const inside = all.filter(a => !a.off).sort((a, b) => a.r - b.r || (a.r ? a.x - b.x : a.due - b.due)), near = all.filter(a => a.off).sort((a, b) => a.off - b.off || a.x - b.x)
  const out = [], spare = []
  for (const a of [...inside, ...near]) { if (out.length === n) break; if (a.r === 1 && fresh-- <= 0) spare.push(a); else out.push(a) }
  return [...out, ...spare].slice(0, n).sort((a, b) => a.x - b.x).map(a => a.w)
}
export const weakest = (bank, mem, n) => bank.filter(w => seen(w, mem) && solid(w, mem) < 45).sort((a, b) => solid(a, mem) - solid(b, mem)).slice(0, n)
export const known = (bank, mem) => bank.filter(w => solid(w, mem) >= 60)

// ---- the fighter
export const STATS = ['power', 'speed', 'stamina', 'tech']
export const daysBetween = (a, b) => a ? Math.round((Date.parse(b) - Date.parse(a)) / DAY) : 0
// One free rest day, then he loses 3 points a day per stat, never below half of what he built.
export const effective = (v, idle) => Math.max(v / 2, v - 3 * Math.max(0, idle - 1))
export const grow = (v, points) => Math.min(100, v + points * (1 - v / 125))
export const rank = xp => 1 + Math.floor(STATS.reduce((a, k) => a + xp[k], 0) / 20)

export const COUNTER = 8
export const windowMs = (round, n, bonus = 0) => [1900, 1650, 1450, 1500][Math.min(round, 4) - 1] + 550 * (n - 1) + bonus

// wen4 -> wèn, for the live preview and the word cards
const ROW = { a: 'āáǎà', e: 'ēéěè', i: 'īíǐì', o: 'ōóǒò', u: 'ūúǔù' }
export const pretty = s => s.toLowerCase().replace(/([a-z]+)([1-5])/g, (_, syl, n) => {
  if (n === '5') return syl
  const i = /[ae]/.test(syl) ? syl.search(/[ae]/) : syl.includes('ou') ? syl.indexOf('o') : syl.search(/[aeiou][^aeiou]*$/)
  return i < 0 ? syl : syl.slice(0, i) + ROW[syl[i]][n - 1] + syl.slice(i + 1)
})
