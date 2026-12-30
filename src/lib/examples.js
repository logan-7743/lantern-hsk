// Example sentences for a word, from Chinese that is already in the course: practice sentences, grammar guides, stories and
// theater episodes. A word that is in none of them has no example; nothing is made up.
import { GRAMMAR, STORIES, UNITS, WORD_BY_ID } from '../data/index'
import EPISODES from '../data/episodes/index'
import WRITTEN from '../data/written'
import { groupByPinyin, joinKnown } from './words'

// Lines where the word is there but means something else: 没关系 (never mind) for 关系, 跑过去 (run over there) for 过去.
const OTHER_SENSE = { 关系: /没关系/, 过去: /跑过去/ }

// [{ zh, py, en, words, practice? }], words = the line cut into words, so 地方 is not found inside another word.
let LINES = null
function lines() {
  if (LINES) return LINES
  const cut = l => ({ zh: l.zh, py: l.py, en: l.en.replace(/^\([^)]*\)\s*/, ''), words: joinKnown(groupByPinyin(l.zh, l.py) || [], w => !!WORD_BY_ID[w]) })
  return LINES = [
    ...UNITS.flatMap(u => u.sentences).filter(([t]) => WRITTEN[t.join('')]).map(([t, en]) => { const [zh, py] = WRITTEN[t.join('')]; return { zh, py, en, words: t, practice: true } }),
    ...GRAMMAR.flatMap(g => g.tip.examples).map(([zh, py, en]) => cut({ zh, py, en })),
    ...STORIES.flatMap(s => s.items.filter(i => i.zh)).map(cut),
    ...EPISODES.flatMap(e => e.scenes.flatMap(s => s.beats)).map(cut),
  ]
}

const found = new Map()
export function examplesOf(h, n = 2) {
  if (!found.has(h)) {
    const seen = new Set()
    // Practice sentences first (one idea each, and they make sense on their own), then the others, shortest first.
    found.set(h, lines().filter(l => l.words.includes(h) && l.zh.replace(/[^\u3400-\u9fff]/g, '') !== h && !OTHER_SENSE[h]?.test(l.zh) && !seen.has(l.zh) && seen.add(l.zh))
      .sort((a, b) => !!b.practice - !!a.practice || a.zh.length - b.zh.length))
  }
  return found.get(h).slice(0, n)
}
