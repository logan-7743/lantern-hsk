import { UNIQUE_WORDS as ALL_WORDS, UNITS } from '../data/index'
import { shuffle, sample, uid } from './util'
import { toneVariants } from './pinyin'
import { metrics, priority, ago, fmtMs, SKILL_NAMES } from './analytics'

// Exercise shapes:
//  tip      { tip }                     grammar guide card (not graded)
//  teach    { word }
//  choice   { mode: meaning|reverse|listen|tones, word, options: [{label, sub?}], answer }
//  write    { target, en, word?, audio? } type the Chinese characters (use your IME); audio = hear the word, no English shown
//  (typing pinyin was retired: every typed answer is characters)
//  speak    { text, en, word? }         say it out loud (speech recognition)
//  match    { words }                   tap pairs hanzi <-> english
//  sentence { zh: [tokens], en, bank, audio? }  build the sentence from tiles
//  transcribe { text, en, py?, voice? }  full-sentence dictation: hear it, type every character

export const FOCUS_MODES = [
  { id: 'mixed', label: 'Mixed', icon: '◎', desc: 'A bit of everything' },
  { id: 'vocab', label: 'Vocab', icon: '字', desc: 'Meanings, characters, tones' },
  { id: 'listening', label: 'Listening', icon: '耳', desc: 'Audio only, dictation' },
  { id: 'transcribe', label: 'Dictation', icon: '听', desc: 'Hear whole sentences, type every word' },
  { id: 'speaking', label: 'Speaking', icon: '口', desc: 'Say words and sentences aloud' },
  { id: 'writing', label: 'Writing', icon: '笔', desc: 'Type the characters' },
]

const INTRO = { mixed: 'meaning', vocab: 'meaning', listening: 'listen', speaking: 'speak', writing: 'write', transcribe: 'listen' }
const POOL = {
  // Mostly recall (typing) rather than recognition (multiple choice): 2 of 5 are choices.
  mixed: ['write', 'listen', 'dictation', 'reverse', 'write'],
  vocab: ['reverse', 'tones', 'meaning'],
  listening: ['dictation', 'listen'],
  speaking: ['speak'],
  writing: ['write', 'dictation'],
  transcribe: ['dictation', 'write'],
}
const HAS_MATCH = { mixed: true, vocab: true }

function distractors(word, n) {
  const sameLevel = ALL_WORDS.filter(w => w.h !== word.h && w.e !== word.e && w.level === word.level)
  return sample(sameLevel.length >= n ? sameLevel : ALL_WORDS.filter(w => w.h !== word.h), n)
}

function choice(mode, word) {
  if (mode === 'tones') {
    const opts = shuffle([word.p, ...toneVariants(word.p, 3)])
    return { type: 'choice', mode, word, options: opts.map(label => ({ label })), answer: opts.indexOf(word.p) }
  }
  const opts = shuffle([word, ...distractors(word, 3)])
  return {
    type: 'choice', mode, word,
    options: opts.map(w => ({ label: mode === 'meaning' ? w.e : w.h, sub: mode === 'meaning' ? null : w.p })),
    answer: opts.indexOf(word),
  }
}

function wordEx(kind, w) {
  // 一/不 change tone in speech (yī -> yì/yí), so a "pick the tones" question would be ambiguous.
  if (kind === 'tones' && /[一不]/.test(w.h)) kind = 'reverse'
  switch (kind) {
    case 'type': // fall through: typed answers are always characters now
    case 'write': return { type: 'write', word: w, target: w.h, en: w.e }
    case 'dictation': return { type: 'write', word: w, target: w.h, en: w.e, audio: true }
    case 'speak': return { type: 'speak', word: w, text: w.h, en: w.e }
    default: return choice(kind, w)
  }
}

const transcribeEx = ([zh, en]) => ({ type: 'transcribe', text: zh.join(''), en })

function sentenceEx([zh, en], mode, variant = 0) {
  if (mode === 'speaking') return { type: 'speak', text: zh.join(''), en }
  if (mode === 'transcribe') return transcribeEx([zh, en])
  // Mixed and listening alternate tile-building with full dictation.
  if ((mode === 'mixed' || mode === 'listening') && variant % 2 === 1) return transcribeEx([zh, en])
  if (mode === 'writing' && variant % 2 === 1) return { type: 'write', target: zh.join(''), en }
  const others = UNITS.flatMap(u => u.sentences).flatMap(s => s[0]).filter(t => !zh.includes(t))
  const extra = sample([...new Set(others)], Math.min(3, Math.max(2, Math.floor(zh.length / 2))))
  return { type: 'sentence', zh, en, bank: shuffle([...zh, ...extra]), audio: mode === 'listening' }
}

const keyed = ex => ex.map(e => ({ ...e, key: uid() }))

export function buildLesson(lesson, mode = 'mixed') {
  const ws = lesson.words
  const pool = POOL[mode]
  let ex = []
  if (lesson.kind === 'learn') {
    if (lesson.tip) ex.push({ type: 'tip', tip: lesson.tip, unitTitle: lesson.unit.title })
    ws.forEach(w => ex.push({ type: 'teach', word: w }, wordEx(INTRO[mode], w)))
    if (HAS_MATCH[mode]) ex.push({ type: 'match', words: sample(ws, 5) })
    shuffle(ws).forEach((w, i) => ex.push(wordEx(pool[i % pool.length], w)))
    const related = lesson.unit.sentences.filter(s => s[0].some(t => ws.some(w => w.h === t)))
    related.slice(0, mode === 'transcribe' ? 4 : 2).forEach((s, i) => ex.push(sentenceEx(s, mode, i)))
  } else {
    ex = reviewSet(ws, 10, mode)
    lesson.unit.sentences.forEach((s, i) => ex.push(sentenceEx(s, mode, i)))
  }
  return keyed(ex)
}

function reviewSet(words, n, mode) {
  const pool = POOL[mode]
  const picked = sample(words, n)
  const ex = picked.map(w => wordEx(pool[Math.floor(Math.random() * pool.length)], w))
  if (HAS_MATCH[mode] && picked.length >= 4) ex.splice(Math.floor(ex.length / 2), 0, { type: 'match', words: sample(picked, 5) })
  return ex
}

export const buildPractice = (words, mode = 'mixed') => keyed(reviewSet(words, 12, mode))

// Test-out quiz: no teaching, no matching, a mix of the mode's exercise types + sentences.
export function buildTestOut(units, mode = 'mixed') {
  const words = units.flatMap(u => ALL_WORDS.filter(w => w.unit === u.id))
  const pool = POOL[mode]
  const ex = sample(words, 14).map((w, i) => wordEx(pool[i % pool.length], w))
  sample(units.flatMap(u => u.sentences), 3).forEach((s, i) => ex.push(sentenceEx(s, mode, i)))
  return keyed(shuffle(ex))
}
export const PASS_MARK = 0.8

// Grammar drill for one grammar point: the guide, then sentences that use the pattern (build from tiles,
// dictate, write from English), then the guide's own example sentences as dictation.
export function buildGrammar(g) {
  const main = g.anchors[0]
  const withPattern = g.unit.sentences.filter(([zh]) => main && zh.join('').includes(main))
  const sents = (withPattern.length >= 2 ? withPattern : g.unit.sentences).slice(0, 5)
  const ex = [{ type: 'tip', tip: g.tip, unitTitle: g.unit.title }]
  sents.forEach(([zh, en], i) => ex.push(
    i % 3 === 0 ? sentenceEx([zh, en], 'mixed', 0) : i % 3 === 1 ? transcribeEx([zh, en]) : { type: 'write', target: zh.join(''), en }))
  g.tip.examples.forEach(([zh, py, en]) => ex.push({ type: 'transcribe', text: zh, en, py }))
  return keyed(ex)
}

// Dictate a whole story: every spoken line (4+ characters) becomes a transcription, in the story's own voices.
export function buildStoryDictation(story, roles) {
  return keyed(story.items
    .filter(it => it.zh && [...it.zh.replace(/[^\u4e00-\u9fff]/g, '')].length >= 4)
    .map(it => ({ type: 'transcribe', text: it.zh, en: it.en, py: it.py, voice: roles[it.s], speaker: it.s })))
}

// ---------- Smart sessions (dynamic lessons driven by analytics) ----------

const SKILL_TO_KIND = { recog: ['meaning', 'reverse'], listen: ['listen', 'dictation'], produce: ['write'], speak: ['speak'] }
const pickOne = a => a[Math.floor(Math.random() * a.length)]

// Choose the exercise that targets this word's weakness, within the focus mode.
function smartKind(m, mode) {
  let wanted
  if (m.flags.includes('slow')) wanted = ['meaning', 'reverse']            // speed drill on recognition
  else if (m.weakSkill && m.weakAcc < 0.7) wanted = SKILL_TO_KIND[m.weakSkill]
  else if (m.flags.includes('fading')) wanted = ['write', 'reverse', 'dictation'] // active recall
  else wanted = POOL.mixed
  const allowed = mode === 'mixed' ? wanted : wanted.filter(k => POOL[mode].includes(k))
  return pickOne(allowed.length ? allowed : POOL[mode])
}

function whyText(m) {
  const bits = []
  if (m.flags.includes('struggling')) bits.push(`missed ${Math.round(m.errRate * 100)}% of the time`)
  if (m.flags.includes('slow')) bits.push(`slow recall (${fmtMs(m.medianMs)})`)
  if (m.flags.includes('fading')) bits.push(`last seen ${ago(m.daysSince)}`)
  if (!bits.length && m.weakSkill && m.weakAcc < 0.7) bits.push(`weak at ${SKILL_NAMES[m.weakSkill].toLowerCase()}`)
  if (!bits.length) bits.push(`mastery ${m.mastery}`)
  return '◎ ' + bits.join(' · ')
}

// words: candidate word objects; wordStats: state.words. Returns { exercises, picked }.
export function buildSmart(words, wordStats, mode = 'mixed', n = 10) {
  const now = Date.now()
  const ranked = words
    .map(w => ({ w, m: metrics(wordStats[w.h], now) }))
    .filter(x => x.m)
    .sort((a, b) => priority(b.m) - priority(a.m))
    .slice(0, n)
  const ex = []
  for (const { w, m } of ranked) {
    // Badly struggling words get a quick refresher card first.
    if (m.flags.includes('struggling') && m.errRate >= 0.5) ex.push({ type: 'teach', word: w, why: whyText(m) })
    ex.push({ ...wordEx(smartKind(m, mode), w), why: whyText(m) })
  }
  // A second, different pass on the top half so weak words are seen twice.
  shuffle(ranked.slice(0, Math.ceil(ranked.length / 2))).forEach(({ w, m }) =>
    ex.push({ ...wordEx(pickOne(POOL[mode]), w), why: '◎ second look' }))
  if (HAS_MATCH[mode] && ranked.length >= 4) ex.splice(Math.min(4, ex.length), 0, { type: 'match', words: sample(ranked.map(r => r.w), 5) })
  return { exercises: keyed(ex), picked: ranked }
}
