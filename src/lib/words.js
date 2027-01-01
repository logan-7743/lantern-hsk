// Where the words are in a line of Chinese.
// Story lines carry pinyin written word by word ("rēng de dàochù"), so the spaces in it say how to group the characters.
// That beats guessing from a dictionary, which reads 扔得到处 as 得到 + 处.
import { SPEAKERS } from '../data/index'

const SYL = /(?:[zcs]h|[bpmfdtnlgkhjqxzcsryw])?[aeiouü]+(?:(?:ng|n|r)(?![aeiouü]))?/g
export const plain = s => s.normalize('NFD').replace(/u\u0308/g, 'ü').replace(/[\u0300-\u036f]/g, '')
const HAN = /[\u3400-\u9fff]/

// People in the stories. The speakers whose pinyin starts with a capital are names; the rest are roles (司机, 妈妈).
const TITLED = {
  张叔叔: 'Uncle Zhang', 李叔叔: 'Uncle Li', 张阿姨: 'Auntie Zhang', 张姐: 'Zhang, said to a slightly older woman', 王老板: 'Boss Wang',
  王经理: 'Manager Wang', 陈总: 'Chen, the head of the company', 王师傅: 'Wang, a skilled worker or driver', 陈老师: 'Teacher Chen', 王校长: 'Principal Wang', 周老师: 'Teacher Zhou',
}
export const NAMES = Object.fromEntries(Object.entries(SPEAKERS).filter(([, p]) => /^\p{Lu}/u.test(p))
  .map(([w, p]) => [w, { p, e: `a person’s name (${TITLED[w] || plain(p)})` }]))

// The pieces of zh, punctuation included; null when the pinyin does not line up with the characters.
export function groupByPinyin(zh, py) {
  const chars = [...zh], out = []
  let i = 0
  const punct = () => { while (i < chars.length && !HAN.test(chars[i])) out.push(chars[i++]) }
  for (const raw of py.split(/\s+/)) {
    const tok = raw.replace(/[^\p{L}\p{M}'’-]/gu, '')
    if (!tok) continue
    punct()
    const low = plain(tok).toLowerCase()
    const syl = low.split(/['’-]/).reduce((n, part) => n + (part.match(SYL)?.length || 0), 0)
    if (!syl) return null
    let t = ''
    for (let k = 0; k < syl; k++) { if (!HAN.test(chars[i] || '')) return null; t += chars[i++] }
    if (low.endsWith('r') && chars[i] === '儿') t += chars[i++] // nàr = 那儿
    out.push(t)
  }
  punct()
  return i === chars.length ? out : null
}

// Join neighbours that make up one entry (小 + 王, or a course word whose pinyin is written apart).
export function joinKnown(parts, isWord) {
  const out = []
  for (let i = 0; i < parts.length;) {
    let n = 1
    for (let k = Math.min(4, parts.length - i); k > 1; k--) if (isWord(parts.slice(i, i + k).join(''))) { n = k; break }
    out.push(parts.slice(i, i + n).join(''))
    i += n
  }
  return out
}
