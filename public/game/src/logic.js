// Pure rules: reading typed pinyin, judging an answer, damage and word order. No DOM, so node can test it.
const MARK = { '\u0304': 1, '\u0301': 2, '\u030c': 3, '\u0300': 4 }

// Tones typed for each syllable of `py`, or null when the letters are a different word. 0 = no tone given.
export function readTones(input, py) {
  const want = py.map(s => s.slice(0, -1)), tones = want.map(() => 0)
  let syl = 0, at = 0
  for (const c of input.normalize('NFD').toLowerCase().replace(/u\u0308/g, 'v')) { // ü is kept as v: lv4, lǜ and lü4 are the same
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

// ---- speed. A fully right answer is slow (0), quick (1) or lightning (2). Slow pays the normal amount.
const FAST = [{ say: '', times: 1, yuan: 0, hit: 0, price: 0 }, { say: '快！', times: 1.25, yuan: 1, hit: 1, price: 500 }, { say: '闪电！', times: 1.5, yuan: 2, hit: 2, price: 1000 }]
export const reward = fast => FAST[fast] || FAST[0]
// Seconds allowed for lightning and quick: a base, plus so much for each key, tile or (by ear) nothing.
const PACE = { type: [[1.8, .3], [3.5, .45]], build: [[2, 1.1], [4, 1.8]], hear: [[1.7, 0], [3, 0]] }
export const pace = (how, secs, n = 0) => { const [bolt, quick] = PACE[how].map(([base, each]) => base + each * n); return secs <= bolt ? 2 : secs <= quick ? 1 : 0 }
// Typing: keys in the pinyin of the word you said, plus a moment to read the sentence around it.
export function typed(line, word, secs) {
  const py = line.alts?.find(([w]) => w === word)?.[1] || line.py
  return pace('type', secs - .1 * [...line.pre + line.post].length, py.join('').length)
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
const ROW = { a: 'āáǎà', e: 'ēéěè', i: 'īíǐì', o: 'ōóǒò', u: 'ūúǔù', v: 'ǖǘǚǜ' }
export const pretty = s => s.toLowerCase().replace(/([a-z]+)([1-5])/g, (_, syl, n) => {
  if (n === '5') return syl
  const i = /[ae]/.test(syl) ? syl.search(/[ae]/) : syl.includes('ou') ? syl.indexOf('o') : syl.search(/[aeiouv][^aeiouv]*$/)
  return i < 0 ? syl : syl.slice(0, i) + ROW[syl[i]][n - 1] + syl.slice(i + 1)
}).replace(/v/g, 'ü')

// ---- the noodle shop. A dish costs its base price the first time and a quarter more for every time he has had it, three times the base at most.
export const dishPrice = (base, times = 0) => Math.min(base * 3, Math.ceil(base * (1 + times / 4)))
// n dishes for this visit: ones never ordered first, then the ones ordered least; among equals the `liked` ones (words he has studied), then luck.
// If he can't pay for any of them but could pay for something else, the cheapest of those takes the last place.
export function menu(dishes, ate, n, money, liked = () => false, rnd = Math.random) {
  const cost = d => dishPrice(d.price, ate[d.id]), all = dishes.map(d => ({ d, t: Math.min(ate[d.id] || 0, 3), l: liked(d) ? 0 : 1, x: rnd() })).sort((a, b) => a.t - b.t || a.l - b.l || a.x - b.x).map(a => a.d), out = all.slice(0, n)
  if (!out.some(d => cost(d) <= money)) { const cheap = all.slice(n).filter(d => cost(d) <= money).sort((a, b) => cost(a) - cost(b))[0]; if (cheap) out[out.length - 1] = cheap }
  return out
}

// ---- what to study first: which Lantern track and units hold the words an activity uses.
// course = { tracks: [{ id, title, units: [{ id, words: [hanzi] }] }] }, from scripts/course.mjs.
// Course words in some Chinese, longest match first, so 加油站 is not also 加油. One-character course words are left out
// unless `min` is 1: without knowing where words start and end, 雷 turns up in every 雷总.
export function wordsIn(texts, course, min = 2) {
  const all = new Set(course.tracks.flatMap(t => t.units.flatMap(u => u.words))), max = Math.max(1, ...[...all].map(w => [...w].length)), out = new Set()
  for (const text of [texts].flat()) {
    const c = [...text]
    for (let i = 0; i < c.length;) {
      let n = Math.min(max, c.length - i)
      while (n >= min && !all.has(c.slice(i, i + n).join(''))) n--
      if (n >= min) { out.add(c.slice(i, i + n).join('')); i += n } else i++
    }
  }
  return [...out]
}
// [{ id, title, n, units: [{ id, title, no (1 for the track's first unit), n }] }] for the tracks that have any of the words, most words first.
export const tally = (words, course) => {
  const has = new Set(words)
  return course.tracks.map(t => {
    const units = t.units.map((u, i) => ({ id: u.id, title: u.title, no: i + 1, n: u.words.filter(w => has.has(w)).length })).filter(u => u.n)
    return { id: t.id, title: t.title, n: new Set(t.units.flatMap(u => u.words.filter(w => has.has(w)))).size, units }
  }).filter(t => t.n).sort((a, b) => b.n - a.n)
}
// The track to do first, and a second one if it is close (at least 70% as many words). Up to four units each, the ones with the most words.
// null when fewer than `least` words point anywhere: then there is nothing honest to say.
export function prepare(words, course, least = 3) {
  const ts = tally(words, course)
  if (!ts.length || ts[0].n < least) return null
  return ts.slice(0, 2).filter(t => t.n >= ts[0].n * .7).map(t => ({ ...t, units: [...t.units].sort((a, b) => b.n - a.n || a.no - b.no).slice(0, 4).sort((a, b) => a.no - b.no) }))
}
// A unit is finished when all three of its lessons are: completed = { '<unit id>-1': …, '-2', '-3' }.
export const finished = (unit, completed) => [1, 2, 3].every(n => completed?.[`${unit.id}-${n}`])
// 1, 2, 3, 6 -> "units 1–3, 6"
export const span = nos => {
  const runs = []
  for (const n of nos) { const r = runs.at(-1); if (r && r[1] === n - 1) r[1] = n; else runs.push([n, n]) }
  return (nos.length === 1 ? 'unit ' : 'units ') + runs.map(([a, b]) => a === b ? a : b === a + 1 ? `${a}, ${b}` : `${a}–${b}`).join(', ')
}
// "Prepare: Business & Work, units 1–4 · you’ve finished 2 of 4". Without `completed` (the game on its own) only the track is named.
export function advice(rec, completed, lead = 'Prepare') {
  if (!rec) return ''
  return `${lead}: ` + rec.map(t => {
    if (!completed) return t.title
    const done = t.units.filter(u => finished(u, completed)).length
    return `${t.title}, ${span(t.units.map(u => u.no))} · ${done === t.units.length ? 'all finished' : `you’ve finished ${done} of ${t.units.length}`}`
  }).join('; ')
}
