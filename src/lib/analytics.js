import { retrievability } from './fsrs'
import { SKILLS, SOURCES, mistakes, percent, total } from './answers'
// Per-word learning analytics: accuracy, error rate, recognition speed, recency/forgetting, per-skill accuracy.
// These drive Smart sessions (dynamic lessons) and the Insights page.

const DAY = 864e5
const HALF_LIFE = [0.5, 1, 2, 4, 8, 16, 32] // days, by spaced-repetition box
const clamp = (x, a = 0, b = 1) => Math.max(a, Math.min(b, x))

export const SKILL_NAMES = { recog: 'Recognition', listen: 'Listening', produce: 'Recall & writing', speak: 'Speaking' }

// Which skill an exercise exercises.
export function skillOf(ex) {
  if (ex.type === 'choice') return ex.mode === 'listen' ? 'listen' : 'recog'
  if (ex.type === 'type') return ex.audio ? 'listen' : 'produce'
  if (ex.type === 'write') return ex.audio ? 'listen' : 'produce'
  if (ex.type === 'speak') return 'speak'
  return 'recog' // match
}

// Add one attempt to a word's record. ms = response time (null if not measured).
export function applyAttempt(w, { ok, ms = null, skill = 'recog' }, now = Date.now()) {
  const hist = [...(w.hist || []), { t: now, ok, ms: ms == null ? null : Math.round(Math.min(ms, 30000)), k: skill }].slice(-24)
  const skills = { ...(w.skills || {}) }
  const s = { r: 0, w: 0, ...skills[skill] }
  ok ? s.r++ : s.w++
  skills[skill] = s
  return { ...w, hist, skills, first: w.first || now, last: now }
}

export function metrics(w, now = Date.now()) {
  if (!w) return null
  const hist = w.hist || []
  const attempts = (w.right || 0) + (w.wrong || 0)
  // Recency-weighted accuracy: recent attempts count more.
  let num = 0, den = 0
  hist.forEach((a, i) => { const wt = Math.pow(1.25, i); num += wt * (a.ok ? 1 : 0); den += wt })
  const acc = den ? num / den : attempts ? w.right / attempts : 0
  const errRate = attempts ? w.wrong / attempts : 0
  // Recognition speed: median time of correct recognition answers.
  const times = hist.filter(a => a.ok && a.ms != null && a.k === 'recog').map(a => a.ms).sort((a, b) => a - b)
  const medianMs = times.length ? times[Math.floor(times.length / 2)] : null
  const speed = medianMs == null ? 0.5 : clamp(1 - (medianMs - 2000) / 6000) // <=2s fast, >=8s slow
  // Forgetting curve: estimated recall probability now.
  const daysSince = w.last ? (now - w.last) / DAY : null
  // FSRS recall probability when the word has a memory model; older records fall back to the box half-life.
  const retention = daysSince == null ? 0.5 : w.s ? retrievability(daysSince, w.s) : Math.pow(2, -daysSince / HALF_LIFE[w.box || 0])
  const mastery = attempts ? Math.round(100 * (0.45 * acc + 0.2 * speed + 0.35 * retention)) : 0
  // Weakest skill with enough data.
  let weakSkill = null, weakAcc = 1
  for (const [k, s] of Object.entries(w.skills || {})) {
    const n = s.r + s.w
    if (n >= 2 && s.r / n < weakAcc) { weakAcc = s.r / n; weakSkill = k }
  }
  const flags = []
  if (attempts >= 3 && errRate >= 0.35) flags.push('struggling')
  if (medianMs != null && medianMs > 6000 && times.length >= 2) flags.push('slow')
  if (attempts && retention < 0.5) flags.push('fading')
  if (mastery >= 80 && !flags.length) flags.push('strong')
  return { attempts, acc, errRate, medianMs, speed, daysSince, retention, mastery, weakSkill, weakAcc, flags }
}

export const FLAG_INFO = {
  struggling: { label: 'Struggling', icon: '✕', desc: 'Wrong 35%+ of the time' },
  slow: { label: 'Slow recall', icon: '⏱', desc: 'Takes over 6s to recognise' },
  fading: { label: 'Fading', icon: '◐', desc: 'Probably forgotten since last seen' },
  strong: { label: 'Strong', icon: '◆', desc: 'Mastery 80+' },
}

// Priority for a Smart session (higher = practise sooner).
export function priority(m) {
  if (!m) return 0
  let p = 100 - m.mastery
  if (m.flags.includes('struggling')) p += 25
  if (m.flags.includes('fading')) p += 15
  if (m.flags.includes('slow')) p += 10
  return p
}

export const ago = days =>
  days == null ? '—' : days < 1 / 24 ? 'just now' : days < 1 ? `${Math.round(days * 24)}h ago` : days < 14 ? `${Math.round(days)}d ago` : `${Math.round(days / 7)}w ago`

export const fmtMs = ms => (ms == null ? '—' : `${(ms / 1000).toFixed(1)}s`)

// Text summary for curation (pasted to Claude).
export function analyticsReport(state, wordsById) {
  const rows = Object.entries(state.words).map(([h, w]) => ({ h, w: wordsById[h], m: metrics(w) })).filter(r => r.m)
  const by = f => rows.filter(r => r.m.flags.includes(f)).sort((a, b) => priority(b.m) - priority(a.m))
  const fmt = r => `${r.h} ${r.w?.p ?? ''} (${r.w?.e ?? ''}): mastery ${r.m.mastery}, ${Math.round(r.m.errRate * 100)}% wrong over ${r.m.attempts}, recog ${fmtMs(r.m.medianMs)}, last ${ago(r.m.daysSince)}${r.m.weakSkill ? `, weakest ${r.m.weakSkill}` : ''}`
  const skills = {}
  for (const r of rows) for (const [k, s] of Object.entries(r.w && state.words[r.h].skills || {})) { skills[k] ||= { r: 0, w: 0 }; skills[k].r += s.r; skills[k].w += s.w }
  const lines = [
    `Lantern analytics (${new Date().toLocaleDateString('en-CA')}): ${rows.length} words seen, avg mastery ${rows.length ? Math.round(rows.reduce((a, r) => a + r.m.mastery, 0) / rows.length) : 0}`,
    'Skill accuracy: ' + Object.entries(skills).map(([k, s]) => `${SKILL_NAMES[k]} ${Math.round((s.r / (s.r + s.w)) * 100)}% (${s.r + s.w})`).join(', '),
  ]
  for (const f of ['struggling', 'slow', 'fading']) {
    const list = by(f)
    lines.push('', `${FLAG_INFO[f].label} (${list.length}):`, ...list.slice(0, 25).map(r => '  ' + fmt(r)))
  }
  // What went wrong anywhere in the app, not only in lessons.
  const all = mistakes(state.answers)
  if (all.n || all.missed.length) {
    const rate = (name, v) => `${name} ${percent(v) == null ? 'too few to say' : percent(v) + '%'} (${total(v)})`
    lines.push('', `Every graded answer: ${all.n}, first tries only`,
      '  By skill: ' + Object.entries(all.skills).map(([k, v]) => rate(SKILLS[k] || k, v)).join(', '),
      '  By HSK level: ' + (Object.entries(all.levels).map(([l, v]) => rate(l, v)).join(', ') || 'none yet'),
      '  Missed most:')
    for (const m of all.missed.slice(0, 40)) {
      const w = wordsById[m.q]
      lines.push(`    ${m.q}${w ? ` ${w.p} (${w.e})` : m.a ? ` [${m.a}]` : ''}: missed ${m.missed} of ${m.tries}${m.dunno ? `, ${m.dunno}× didn't know` : ''}${m.instead.length ? `, answered ${m.instead.slice(0, 3).map(([c, n]) => `“${c}”${n > 1 ? ` ×${n}` : ''}`).join(', ')}` : ''} · ${m.from.map(s => SOURCES[s] || s).join(', ')}`)
    }
    if (all.looked.length) lines.push('  Looked up more than once: ' + all.looked.slice(0, 30).map(([w, n]) => `${w} ×${n}`).join(' · '))
  }
  // The learner's own "too easy / too hard" marks, for re-levelling content.
  const marks = Object.entries(state.ratings || {}).filter(([, v]) => v?.r)
  for (const [r, label] of [['easy', 'Marked too easy'], ['hard', 'Marked too hard'], ['ok', 'Marked just right']]) {
    const list = marks.filter(([, v]) => v.r === r)
    if (list.length) lines.push('', `${label} (${list.length}):`, '  ' + list.slice(-60).map(([k, v]) => (v.unit ? `${k} [${v.unit}]` : k)).join(' · '))
  }
  const chats = (state.chats || []).slice(-8)
  if (chats.length) {
    lines.push('', 'Recent texting simulations:')
    for (const c of chats) lines.push(`  ${new Date(c.t).toLocaleDateString('en-CA')} ${c.title} (${c.channel}): ${c.overall}/100 · task ${c.scores?.task} · vocab ${c.scores?.vocab} · grammar ${c.scores?.grammar} · register ${c.scores?.register}`)
  }
  const recent = (state.sessions || []).slice(-15)
  if (recent.length) {
    lines.push('', 'Recent sessions:')
    for (const s of recent) lines.push(`  ${new Date(s.t).toLocaleString()} ${s.kind}${s.track ? ' ' + s.track : ''}${s.mode ? ' ' + s.mode : ''}${s.label ? ' (' + s.label + ')' : ''}: ${s.acc != null ? `${Math.round(s.acc * 100)}% over ${s.n}, ` : ''}${Math.round(s.dur / 60000)} min${s.xp ? `, +${s.xp} XP` : ''}`)
  }
  return lines.join('\n')
}
