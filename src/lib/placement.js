// Adaptive placement test: short stages at one HSK level each, moving up or down until we find the edge.
import { shuffle } from './util'

export const LEVELS = [2, 3, 4, 5]
export const START_LEVEL = 3
const STAGE_MIX = ['meaning', 'reverse', 'listen', 'listen', 'reading', 'cloze', 'cloze'] // 7 questions per stage
// Topic tracks (bank `mix: 'topic'`) test the topic's own words: four vocab questions, and the blank is a topic word too.
const TOPIC_MIX = ['meaning', 'meaning', 'reverse', 'reverse', 'listen', 'reading', 'cloze']
const UP = 6 / 7    // >= 6 of 7 right: move up
const DOWN = 3 / 7  // <= 3 of 7 right: move down
export const SOLID = 0.85

// Pick one stage worth of items at `level`, shuffling options (answer index remapped).
export function buildStage(bank, level) {
  const pool = bank.filter(i => i.level === level)
  const used = new Set()
  const out = []
  for (const type of pool[0]?.mix === 'topic' ? TOPIC_MIX : STAGE_MIX) {
    const it = shuffle(pool.filter(i => i.type === type && !used.has(i.id)))[0]
    if (!it) continue
    used.add(it.id)
    const order = shuffle([0, 1, 2, 3])
    out.push({ ...it, options: order.map(k => it.options[k]), answer: order.indexOf(it.answer) })
  }
  // Keep the two listening items apart.
  return shuffle(out)
}

// After a stage: returns the next level to test, or null to stop.
export function nextLevel(level, correct, total, visited) {
  const acc = correct / total
  const next = acc >= UP - 1e-9 ? level + 1 : acc <= DOWN + 1e-9 ? level - 1 : null
  if (next == null || !LEVELS.includes(next) || visited.includes(next)) return null
  return next
}

const pct = (c, t) => (t ? c / t : null)

// answers: [{ level, skill, correct }]
export function summarize(answers) {
  const byLevel = {}, bySkill = {}
  for (const a of answers) {
    byLevel[a.level] ||= { c: 0, t: 0 }; byLevel[a.level].t++; if (a.correct) byLevel[a.level].c++
    bySkill[a.skill] ||= { c: 0, t: 0 }; bySkill[a.skill].t++; if (a.correct) bySkill[a.skill].c++
  }
  const acc = l => pct(byLevel[l]?.c, byLevel[l]?.t)
  const tested = LEVELS.filter(l => byLevel[l])
  // Levels below the lowest tested level count as solid if that level went reasonably well.
  const lowest = tested[0]
  const solid = l => (acc(l) != null ? acc(l) >= SOLID : lowest != null && l < lowest && acc(lowest) >= 0.6)
  let maxSolid = 1
  for (const l of LEVELS) if (solid(l)) maxSolid = l; else break
  const nextAcc = acc(maxSolid + 1) ?? 0
  const score = Math.round((maxSolid + nextAcc) * 10) / 10
  const study = maxSolid + 1
  const label = study > 5 ? 'HSK 5+' : `HSK ${study}`
  const note =
    study > 5 ? 'Above this course: you handled HSK 5 material in this topic.'
      : study === 2 && nextAcc < 0.6 ? 'Start with the fundamentals in this topic.'
        : nextAcc >= 0.6 ? `HSK ${maxSolid} is solid and you're well into HSK ${study}.`
          : nextAcc > 0 ? `HSK ${maxSolid} is solid; HSK ${study} is where the new material is.`
            : `HSK ${maxSolid} looks solid; study at HSK ${study}.`
  return { study, label, score, note, byLevel, bySkill }
}

export const SKILLS = [['vocab', 'Vocabulary'], ['listening', 'Listening'], ['reading', 'Reading'], ['grammar', 'Grammar']]

export function reportText(placement, tracks) {
  const lines = [`Lantern placement results (${new Date().toLocaleDateString('en-CA')})`, '']
  for (const t of tracks) {
    const r = placement[t.id]
    if (!r) { lines.push(`${t.title}: not taken`); continue }
    const lv = LEVELS.filter(l => r.byLevel[l]).map(l => `HSK${l} ${r.byLevel[l].c}/${r.byLevel[l].t}`).join(', ')
    const sk = SKILLS.filter(([k]) => r.bySkill[k]).map(([k, n]) => `${n.toLowerCase()} ${r.bySkill[k].c}/${r.bySkill[k].t}`).join(', ')
    lines.push(`${t.title}: study at ${r.label} (score ${r.score}) | ${lv} | ${sk}`)
    const missed = r.answers.filter(a => !a.correct)
    if (missed.length) lines.push('  missed: ' + missed.map(a => `[L${a.level} ${a.skill}] ${a.prompt} → ${a.right}${a.chose ? ` (chose ${a.chose})` : ' (skipped)'}`).join('; '))
  }
  return lines.join('\n')
}
