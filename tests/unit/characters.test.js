import { describe, expect, test } from 'vitest'
import { pinyin } from 'pinyin-pro'
import FAMILIES from '../../src/data/families'
import RADICALS from '../../src/data/radicals'
import { STORIES, WORD_BY_ID } from '../../src/data/index'
import { lineWords, lookup, splitRun, wordAt } from '../../src/lib/dict'
import { groupByPinyin, plain } from '../../src/lib/words'
import { MAPS, judge, sides, wordsOf } from '../../src/lib/wordmap'
import { alike, answerRadical, buildRadicalQuiz, isKnown } from '../../src/lib/radicals'
import { mergeState } from '../../src/lib/merge'
import { defaultState } from '../../src/lib/store'

const letters = s => plain(s).toLowerCase().replace(/ü/g, 'u').replace(/[^a-z]/g, '')

describe('words in story lines', () => {
  const lines = STORIES.flatMap(s => s.items.filter(i => i.zh))
  test('the pinyin lines up with the characters in every line, and nothing is lost', () => {
    for (const l of lines) {
      expect(groupByPinyin(l.zh, l.py)?.join(''), l.zh).toBe(l.zh)
      expect(lineWords(l.zh, l.py).map(w => w.t).join('')).toBe(l.zh)
    }
  })
  test('names stay in one piece and are explained as names', () => {
    const l = lines.find(x => x.zh.startsWith('小王，你又把袜子'))
    const ws = lineWords(l.zh, l.py)
    expect(ws[0]).toMatchObject({ t: '小王', name: true })
    expect(ws.map(w => w.t)).toEqual(expect.arrayContaining(['袜子', '到处']))
    expect(lookup('小王').readings[0]).toEqual({ p: 'Xiǎo Wáng', e: 'a person’s name (Xiao Wang)' })
    expect(lookup('司机')?.name).toBeUndefined()
  })
  test('a word is found from any of its characters, without the pinyin', () => {
    expect(splitRun('扔得到处都是')).toContain('到处')
    expect(wordAt('小林一开始为什么不高兴？', 1)).toEqual({ w: '小林', start: 0 })
    expect(wordAt('好，打扰一下', 3)).toEqual({ w: '打扰', start: 2 })
    expect(wordAt('好，打扰', 1)).toBeNull()
  })
})

describe('word map', () => {
  test('every family word has its character, a meaning and pinyin that matches', () => {
    for (const [c, , ws] of FAMILIES) {
      expect(new Set(ws.map(w => w[0])).size, c).toBe(ws.length)
      for (const [h, p, e] of ws) {
        expect(h).toContain(c)
        expect(e.length, h).toBeGreaterThan(0)
        if (h !== '一会儿') expect(letters(p), h).toBe(letters(pinyin(h)).replace('chuanchang', 'chuanzhang'))
      }
    }
  })
  test('every map has 6 to 18 different words, split evenly', () => {
    expect(new Set(MAPS).size).toBe(MAPS.length)
    for (const c of MAPS) {
      const ws = wordsOf(c), [l, r] = sides(c, ws)
      expect(ws.length, c).toBeGreaterThanOrEqual(6)
      expect(ws.length, c).toBeLessThanOrEqual(18)
      expect(new Set([...l, ...r].map(w => w.h)).size, c).toBe(ws.length)
      expect(Math.abs(l.length - r.length), c).toBeLessThanOrEqual(1)
    }
  })
  test('answers in the test', () => {
    const real = w => w === '理智'
    expect(judge('理', ' 理由。', [], real)).toEqual({ w: '理由', r: 'new' })
    expect(judge('理', '理由', ['理由'], real).r).toBe('again')
    expect(judge('理', '学生', [], real).r).toBe('missing')
    expect(judge('理', '理智', [], real).r).toBe('bonus')
    expect(judge('理', '理猫', [], real).r).toBe('unknown')
    expect(judge('理', '理', [], () => true).r).toBe('unknown')
    expect(judge('理', 'liyou', [], real).r).toBe('empty')
  })
})

describe('radicals', () => {
  // The Unicode radical-stroke order puts each character after its radical, so sorting finds the radical of any character.
  const KANGXI = [...'一丨丶丿乙亅二亠人儿入八冂冖冫几凵刀力勹匕匚匸十卜卩厂厶又口囗土士夂夊夕大女子宀寸小尢尸屮山巛工己巾干幺广廴廾弋弓彐彡彳心戈戶手支攴文斗斤方无日曰月木欠止歹殳毋比毛氏气水火爪父爻爿片牙牛犬玄玉瓜瓦甘生用田疋疒癶白皮皿目矛矢石示禸禾穴立竹米糸缶网羊羽老而耒耳聿肉臣自至臼舌舛舟艮色艸虍虫血行衣襾見角言谷豆豕豸貝赤走足身車辛辰辵邑酉釆里金長門阜隶隹雨靑非面革韋韭音頁風飛食首香馬骨高髟鬥鬯鬲鬼魚鳥鹵鹿麥麻黃黍黑黹黽鼎鼓鼠鼻齊齒龍龜龠']
  const order = new Intl.Collator('zh-u-co-unihan')
  const radicalOf = x => KANGXI.filter(k => order.compare(k, x) <= 0).pop()
  test('every example really has that radical', () => {
    expect(order.resolvedOptions().collation).toBe('unihan')
    for (const r of RADICALS) for (const [c] of r.ex) expect(radicalOf(c), `${c} in ${r.id}`).toBe(r.full)
    expect(new Set(RADICALS.map(r => r.id)).size).toBe(RADICALS.length)
  })
  test('quiz questions have one right answer', () => {
    for (let n = 0; n < 40; n++) for (const x of buildRadicalQuiz()) {
      expect(x.options.length).toBe(4)
      const labels = x.options.map(o => o.zh || o.en)
      expect(new Set(labels).size).toBe(4)
      expect(labels.includes('口') && labels.includes('囗')).toBe(false)
      expect(labels[x.answer]).toBe(x.kind === 'meaning' ? x.r.en : x.r.r)
      const shown = x.options.map(o => RADICALS.find(r => (o.zh ? r.id === o.id : r.en === o.en)))
      for (const o of shown) expect(alike(x.r, o), `${x.r.id} with ${o.id}`).toBe(false) // 走 and 辶 both mean walking
      if (x.ex[0] === '问' && x.kind === 'char') expect(labels).not.toContain('口')
    }
    const [walk, run] = ['辶', '走'].map(id => RADICALS.find(r => r.id === id))
    expect(alike(walk, run)).toBe(true)
  })
  test('two in a row makes it known, a miss starts over, and known ones come last', () => {
    let m = answerRadical({}, '氵', true, 1)
    expect(isKnown(m['氵'])).toBe(false)
    m = answerRadical(m, '氵', true, 2)
    expect(isKnown(m['氵'])).toBe(true)
    expect(buildRadicalQuiz(m, RADICALS.length).pop().r.id).toBe('氵')
    expect(isKnown(answerRadical(m, '氵', false, 3)['氵'])).toBe(false)
  })
})

test('map scores and radicals from two devices are both kept', () => {
  const a = { ...defaultState, maps: { 理: { n: 9, of: 18, times: 1 } }, radicals: { 氵: { ok: 2, reps: 2, last: 5 } } }
  const b = { ...defaultState, maps: { 理: { n: 4, of: 18, times: 3 }, 心: { n: 2, of: 15, times: 1 } }, radicals: { 氵: { ok: 0, reps: 3, last: 9 } } }
  const m = mergeState(a, b, { xp: 0, dailyXp: {} })
  expect(m.maps).toEqual({ 理: { n: 9, of: 18, times: 3 }, 心: { n: 2, of: 15, times: 1 } })
  expect(m.radicals['氵'].ok).toBe(0)
})
test('course words are not lost from the maps', () => {
  expect(wordsOf('心').every(w => !WORD_BY_ID[w.h] || w.course)).toBe(true)
})
