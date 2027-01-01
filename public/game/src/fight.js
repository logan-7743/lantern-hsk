// The fights: his insult, your choice, his punches, the fallout, the endings.
import { LEVELS, ALL, NOTES } from './levels/index.js'
import { damage, hurt, charge, choose, string, lengths, windowMs, readings, file, pretty, reward, COUNTER, BLANK_PAGE, BLOCKED, UNBLOCKED, FINISHER_HURT } from './logic.js'
import { MOVES, shortCalls } from './story.js'
import { $, h, zh, show, read, save, wait, shot, preload, hit, slam, screen, spoken, next, words, opt, ask, echo, filled as line, ARROW } from './ui.js'
import { sfx, voice, music } from './sound.js'
import { bank, hero, keep, learn, stat, weakWords, knownWords } from './hero.js'
import { town } from './town.js'

let L = LEVELS[0], S
const trouble = read('zp-trouble', {})
const key = (k, l = L) => l.id === 'pang' ? k : `${k}-${l.id}` // the first fight's saves keep their old names
export const found = l => read(key('zp-ends', l), []), total = l => Object.keys(l.endings).length
const setBar = (sel, v, max) => {
  const pct = Math.max(0, Math.min(100, v / max * 100)), b = $(sel + ' b')
  b.style.width = pct + '%'; b.classList.toggle('low', pct <= 30); b.parentNode.setAttribute('aria-valuenow', Math.round(pct))
}
const bars = () => { setBar('.me .hp', S.me, S.max); setBar('.him .hp', S.him, L.hp); $('#notes').textContent = L.notebook ? S.notes.length === 1 ? '1 word on file' : `${S.notes.length} words on file` : ''; setBar('.combo', S.combo, 100); $('.combo').classList.toggle('full', S.combo >= 100) }
const label = t => { $('#round').textContent = t }
// The face he makes when nothing is hitting him.
const mood = () => L.fallout[S.fall]?.face || (S.him <= L.hp / 2 ? L.art.angry : L.art.idle)
// Training: power scales every blow, technique fills the meter, speed buys time.
// Fast answers add a little on top; returns how much.
const strike = (n, ...fast) => {
  const blow = n => Math.max(1, Math.round(n * S.mult)), all = blow(fast.reduce((a, f) => a + reward(f).hit, n)), extra = all - blow(n)
  S.him -= all; S.fast += fast.filter(Boolean).length; S.sped += extra; return extra
}
const fill = n => { S.combo = Math.max(0, Math.min(100, S.combo + (n > 0 ? n * (1 + stat('tech') / 100) : n))) }

export function start(level = L) {
  L = level
  preload([...Object.values(L.art), 'logan', 'proud', 'cringe', 'siyu', 'flat']); music('fight')
  const fights = read(key('zp-fights'), 0)
  const food = hero.food || {}, max = Math.round(100 + stat('stamina') * .6 + (food.hp || 0))
  hero.food = null; keep()
  S = { me: max, max, him: L.hp, mult: 1 + stat('power') / 100 * .6 + (food.dmg || 0) / 100, secret: hero.moves.length > 0, combo: food.combo || 0, streak: 0, best: 0, fast: 0, sped: 0, round: 0, turns: 0, audited: 0, queue: [], again: [], seen: new Map(), fall: null, after: [], notes: [], counters: 0, used: [], order: choose(L.taunts, trouble, fights > 0) }
  save(key('zp-fights'), fights + 1)
  if (L.notebook) { const own = weakWords(4), game = file(ALL, trouble); S.notes = [...game.slice(0, Math.max(1, 4 - own.length)), ...own].slice(0, 5) }
  $('.him > span').textContent = L.zh; $('.him .hp').setAttribute('aria-label', L.name + '’s health')
  screen('fight'); bars(); label(L.place)
  shot(L.art.idle); sfx.bell(); voice(L.id === 'pang' ? 'intro' : L.id + '-intro')
  show(h('p', { class: 'taunt' }, zh(L.intro[0])), h('p', { class: 'py' }, L.intro[1]), h('p', { class: 'en' }, L.intro[2]),
    L.notebook && h('p', {}, S.notes.length ? ['Already in your file: ', ...S.notes.flatMap((l, i) => [i ? '、' : '', zh(l.word)])] : 'Your file is empty. Keep it that way.'),
    S.notes.some(l => bank.includes(l)) && h('p', { class: 'dim' }, 'He got into your Lantern account. These are words you keep forgetting.'),
    food.name && h('p', { class: 'dim' }, `Running on ${food.name}: ${food.does}.`),
    next('Talk back', brief))
}

function brief() {
  S.round++
  const over = S.round > 3
  S.queue = over ? S.again.splice(0, 3) : S.order.slice((S.round - 1) * 3, S.round * 3)
  if (!S.queue.length) S.queue = choose(S.order, {}, true).slice(0, 3)
  if (S.round > 1) { S.me = Math.min(S.max, S.me + 20); bars() }
  label(over ? 'Overtime' : `Round ${S.round}`)
  shot('siyu')
  const first = S.round === 1
  show(h('h2', {}, over ? 'Overtime. Siyu has a few of these again.' : first ? 'Siyu has your comebacks. Memorize these words.' : 'Siyu patched you up. New words.'),
    h('div', { class: 'tier' }, h('span', {}, 'Safe'), words(S.queue.map(t => t.safe))), h('div', { class: 'tier savage' }, h('span', {}, 'Savage'), words(S.queue.map(t => t.savage))),
    first && h('p', {}, 'Type them from memory: ', h('b', {}, 'wen4'), ', ', h('b', {}, 'wèn'), ' or ', zh('问'), '. No tones, half the damage. Tap a word to hear it.'),
    next('Fight', turn))
}

// ---- his insult, your choice
async function turn() {
  if (S.him <= 0) return finisher()
  if (L.notebook && S.turns % 2 === 0 && S.audited !== S.turns) { S.audited = S.turns; return audit() }
  const t = S.queue.shift()
  if (!t) return brief()
  S.turns++
  const aside = S.after.shift()
  if (aside) {
    shot(aside[0] === 'pang' ? L.fallout[S.fall]?.face || 'pang' : L.id === 'shou' ? mood() : 'shou')
    show(spoken(aside)); await Promise.all([voice(aside.file), wait(1900)])
  }
  shot(mood()); const said = voice(t.id + '-taunt')
  const top = () => [h('p', { class: 'taunt' }, zh(L.zh, 'who'), zh(t.taunt[0])), h('p', { class: 'py' }, t.taunt[1], h('span', { class: 'en' }, ' · ' + t.taunt[2]))]
  const secs = [20, 17, 14, 17][Math.min(S.round, 4) - 1] * (1 + stat('speed') / 200)
  const play = how => {
    removeEventListener('keydown', keys)
    if (how === 'secret') { S.secret = false; const m = MOVES.find(m => m.id === hero.moves[Math.floor(Math.random() * hero.moves.length)]); return ask(m, [...top(), h('h2', {}, `白师父’s technique: “${m.lit}”`)], secs, said, r => answer(null, m, r, 'secret')) }
    if (how !== 'combo') return ask(t[how], top(), secs, said, r => answer(t, t[how], r, how))
    ask(t.safe, [h('h2', {}, 'Combo: land both, back to back')], secs, wait(0), async a => {
      if (a.kind !== 'crit' && a.kind !== 'weak') return answer(t, t.safe, a, how)
      record(t, t.safe, a.kind)
      shot('proud'); show(line(t.safe, t.safe.word, 'crit'), h('p', {}, t.safe.en)); await voice(t.safe.id + '-reply')
      ask(t.savage, [h('h2', {}, 'And the second one')], secs, wait(0), b => answer(t, t.savage, b.kind === 'crit' && a.kind === 'weak' ? { kind: 'weak', word: b.word, why: 'first' } : b, how, a.fast))
    })
  }
  const option = (how, n, name, text) => h('button', { class: 'pick ' + how, onclick: () => play(how) }, h('b', {}, `${n}  ${name}`), h('span', {}, text))
  const picks = [option('safe', 1, 'Safe', t.safe.en), option('savage', 2, 'Savage', t.savage.en), S.combo >= 100 && option('combo', 3, 'Combo', 'Both, one after the other. Huge damage.'), S.secret && option('secret', S.combo >= 100 ? 4 : 3, '绝招 Secret technique', 'One of 白师父’s idioms, from memory. Once a fight.')].filter(Boolean)
  const keys = e => { const b = picks[e.key - 1]; if (b?.isConnected && !e.repeat && !e.metaKey && !e.ctrlKey) { e.preventDefault(); b.click() } }
  addEventListener('keydown', keys)
  show(...top(), h('div', { class: 'picks' }, ...picks))
  setTimeout(() => picks[0].isConnected && picks[0].focus({ preventScroll: true }), 350)
}

function record(t, l, kind) {
  if (kind !== 'crit') { trouble[l.id] = (trouble[l.id] || 0) + 1; if (t && !S.again.includes(t)) S.again.push(t); if (L.notebook && t && !S.notes.includes(l)) S.notes.push(l) } else if (trouble[l.id]) trouble[l.id]--
  save('zp-trouble', trouble)
  if (bank.includes(l)) learn(l, kind, 'tech', 2)
  S.seen.set(l, kind === 'crit' && S.seen.get(l) !== 'bad' ? 'good' : 'bad')
  S.streak = kind === 'crit' ? S.streak + 1 : 0; S.best = Math.max(S.best, S.streak)
}

const SLAM = { crit: ['爽！', '漂亮！', '牛！'], weak: ['呃……'], trap: ['完蛋！'], miss: ['啊？'], slow: ['……'] }
async function answer(t, l, r, how, first) {
  const good = r.kind === 'crit', weak = r.kind === 'weak', bad = !good && !weak, trap = r.kind === 'trap'
  record(t, l, r.why === 'first' ? 'crit' : r.kind)

  // Say it, then the blow lands, then the explanation.
  shot(good ? 'proud' : trap ? 'cringe' : 'logan')
  if (r.kind !== 'miss' && r.kind !== 'slow') {
    show(line(l, trap ? l.trap.word : l.word, good ? 'crit' : bad ? 'bad' : ''), h('p', {}, trap ? l.trap.en : l.en))
    await Promise.race([voice(`${l.id}-${trap ? 'trap' : bank.includes(l) ? 'line' : 'reply'}`), wait(6500)])
  } else { show(h('p', { class: 'taunt' }, r.kind === 'slow' ? '……' : zh('呃……'))); r.kind === 'slow' ? sfx.crickets() : sfx.dud(); await wait(900) }

  fill(charge(how, r.kind))
  const torn = how === 'audit' && good
  if (torn) S.notes = S.notes.filter(n => n !== l)
  if (trap && L.fallout[l.id]) { S.fall = l.id; S.after = L.fallout[l.id].after.map((a, i) => Object.assign([...a], { file: `${l.id}-after${i}` })) }
  let extra = 0
  const pick = SLAM[r.kind]; slam(torn ? '撕！' : how === 'secret' && !bad ? '绝招！' : how === 'combo' && !bad ? '连击！' : reward(r.fast).say || pick[Math.floor(Math.random() * pick.length)], bad)
  if (bad) { S.me -= hurt(how); shot(L.art.attack); hit('hurt'); sfx.punch(1) }
  else { extra = strike(damage(how, r.kind, S.streak), first, r.fast); shot(good || how === 'combo' ? L.art.hurt : mood()); hit(good ? '' : 'soft'); sfx.punch(good ? how === 'safe' ? .8 : 1.2 : .35) }
  if (torn) sfx.rip()
  if (how === 'combo' && !bad) { await wait(260); hit(); sfx.punch(1.4) }
  bars()
  await wait(bad ? 750 : 1000)
  const note = trap ? l.trap.note : bad ? NOTES[r.kind] : null
  if (note) { shot(L.art.note); voice(trap ? l.id + '-note' : 'note-' + r.kind) }
  const verdict = torn ? `Page torn out. ${S.notes.length ? S.notes.length + ' left in the file.' : 'His file is empty.'}` : good ? S.streak > 1 ? `Clean hit. ${S.streak} in a row.` : 'Clean hit.'
    : weak ? r.why === 'none' ? 'Half a hit: right word, no tones.' : r.why === 'first' ? 'Half a hit: the first word was missing its tones.' : 'Half a hit: right word, wrong tone.'
    : trap ? `You said “${l.trap.gloss}”, not “${l.gloss}”.` : r.kind === 'slow' ? 'Too slow.' : 'Not the word.'
  show(h('p', { class: 'verdict ' + (bad ? 'bad' : r.kind) }, verdict, extra > 0 && [' ', zh(reward(Math.max(first || 0, r.fast || 0)).say), ` +${extra} damage.`]),
    note && spoken(['shou', note[0], '', note[1]]),
    trap && h('p', {}, '✗ ', zh(l.trap.word), ` ${pretty(l.trap.py.join(''))} = ${l.trap.gloss}`),
    h('p', {}, bad ? '✓ ' : '', zh(l.word), ` ${pretty(l.py.join(''))} = ${l.gloss}`, r.word && r.word !== l.word ? ` (${r.word} works too)` : ''),
    h('p', { class: 'say' }, zh(l.pre + l.word + l.post)), h('p', { class: 'en' }, l.en), l.rude && h('p', { class: 'dim' }, l.rude),
    next(S.me <= 0 ? 'Hit the floor' : 'Next', S.me <= 0 ? lose : S.him <= 0 || how === 'audit' ? turn : defend, h('button', { class: 'alt', onclick: () => voice(l.id + '-word') }, 'Hear the word')))
}

// ---- block everything and he leaves an opening: one fast jab with a word you know well. No penalty for missing it.
function counter() {
  const ws = knownWords().filter(w => !S.used.includes(w))
  if (!ws.length || S.him <= 0 || S.counters++ % 2) return turn()
  const w = ws[Math.floor(Math.random() * ws.length)]
  S.used.push(w); shot(mood()); slam('反击！')
  ask({ ...w, pre: '', post: '！', en: w.gloss }, [h('h2', {}, 'He’s wide open. Quick jab, you know this one.')], 9, wait(0), async r => {
    const good = r.kind === 'crit', half = r.kind === 'weak'
    learn(w, r.kind, 'speed')
    if (good || half) {
      const extra = strike(good ? COUNTER : COUNTER / 2, r.fast); S.him = Math.max(1, S.him); fill(15); bars()
      shot(L.art.hurt); hit(good ? '' : 'soft'); slam(reward(r.fast).say || '啪！'); sfx.punch(.9); voice(w.id + '-word')
      show(h('p', { class: 'verdict ' + r.kind }, good ? 'Counter!' : 'Counter, but without the tones.', extra > 0 && ` +${extra} damage for speed.`), h('p', { class: 'say' }, zh(w.word), ` ${pretty(w.py.join(''))}`))
      await wait(1300); return turn()
    }
    sfx.dud()
    show(h('p', { class: 'verdict bad' }, r.kind === 'slow' ? 'He recovered. Too slow.' : 'You swung at air.'), h('p', {}, '✓ ', zh(w.word), ` ${pretty(w.py.join(''))} = ${w.gloss}`), h('p', { class: 'say' }, zh(w.pre + w.word + w.post)), h('p', { class: 'en' }, w.en),
      next('Next', turn, h('button', { class: 'alt', onclick: () => voice(w.id + '-word') }, 'Hear the word')))
  })
}

// ---- his punches: block the side he shouts, ignore the shouts that aren't a side
// ---- the clipboard: every second insult he quizzes you on a word you fumbled
async function audit() {
  const l = S.notes[0], own = bank.includes(l)
  if (l) S.notes.push(S.notes.shift()) // so a page you can’t tear out yet doesn’t come straight back
  shot(l ? L.art.note : 's_blank')
  show(spoken([L.id, L[l ? 'audit' : 'blank'][0], '', L[l ? 'audit' : 'blank'][2]]))
  await Promise.all([voice(`${L.id}-${l ? 'audit' : 'blank'}`), wait(1900)])
  if (l) return ask(l, [h('h2', {}, own ? `From your Lantern file: “${l.gloss}”. Get it right and that page is gone.` : 'He’s using your own mistake. Get it right and that page is gone.')], 17, wait(0), r => answer(null, l, r, 'audit'))
  strike(BLANK_PAGE); S.him = Math.max(1, S.him); shot(L.art.hurt); hit(); slam('空的！'); sfx.punch(1); bars(); await wait(1000)
  show(h('p', { class: 'verdict crit' }, 'Free hit. You’ve given him nothing to use.'), next('Next', turn))
}

const defend = () => L.defence === 'tones' ? evidence() : guard()
function guard() {
  if (read('zp-block', 0)) return punches()
  shot('swing')
  show(h('h2', {}, 'He shouts where every punch is going. He thinks that’s professional.'),
    h('p', {}, 'Block that side with the arrow keys or the buttons, as fast as you can:'),
    h('ul', { class: 'words calls' }, ...L.calls.filter(c => c.dir).map(c => h('li', {}, h('button', { onclick: () => voice('call-' + c.id) }, h('b', { lang: 'zh' }, c.zh.slice(0, -1)), h('span', {}, c.py), h('span', { class: 'code' }, ARROW[c.dir] + ' ' + c.en))))),
    h('p', {}, 'Later he shouts two, three or four in a row. Hear them all, then play them back in order. Some only sound like a direction: skip those.'),
    next('Guard up', () => { save('zp-block', 1); punches() }))
}
async function punches() {
  const calls = L.calls.map(c => ({ ...c, id: 'call-' + c.id })), long = calls.filter(c => c.dir), short = shortCalls(L.id), fakes = calls.filter(c => !c.dir), missed = []
  for (const n of lengths(S.round)) {
    const seq = string(n > 1 ? short : long, S.round > 1 ? fakes : [], n)
    shot(L.art.swing)
    const r = await echo({ seq, ms: windowMs(S.round, n, stat('speed') * 6 + (L.fallout[S.fall]?.slows ? 400 : 0)) })
    if (r.ok) { fill(5 * n); strike(BLOCKED * n); S.him = Math.max(1, S.him); slam(n > 2 ? '全挡住！' : '挡住！'); hit('soft'); sfx.block() }
    else { missed.push([seq, r]); S.me -= UNBLOCKED + 2 * (n - 1); S.streak = 0; shot(L.art.attack); slam('哎哟！', true); hit('hurt'); sfx.punch(.9) }
    bars(); await wait(r.ok ? 850 : 1300)
    if (S.me <= 0) break
  }
  if (!missed.length) return counter()
  shot(mood())
  show(h('p', { class: 'verdict bad' }, missed.length === 1 ? 'One got through.' : 'Both got through.'),
    ...missed.map(([seq, r]) => h('p', {}, r.slow ? 'Too slow: ' : 'He said: ', ...seq.flatMap((c, i) => [i ? '，' : '', zh(c.zh.slice(0, -1)), c.dir ? ` ${c.py} ${ARROW[c.dir]}` : ` ${c.py} (${c.en}, so leave it alone)`]))),
    next(S.me <= 0 ? 'Hit the floor' : 'Next', S.me <= 0 ? lose : turn))
}

// ---- his evidence: two words that differ only in tone. Which one did he say?
function evidence() {
  if (read('zp-read', 0)) return testimony()
  shot(L.art.swing)
  show(h('h2', {}, 'He reads the evidence out loud. Which word did he say?'),
    h('p', {}, 'Two words, same letters, different tones. Hit the left or right arrow, or tap the word. Later he reads two or three in a row, and you give him the order. Get it wrong and you get the clipboard.'),
    h('p', {}, 'Try them: ', ...L.pairs[0].map(w => h('button', { class: 'alt', onclick: () => voice(w.id) }, zh(w.zh), ` ${w.py}`))),
    next('I’m listening', () => { save('zp-read', 1); testimony() }))
}
async function testimony() {
  const missed = []
  for (const { options, said } of readings(L.pairs, S.round)) {
    shot(L.art.swing)
    const r = await echo({ seq: said, options, ms: windowMs(S.round, said.length, 1700 + stat('speed') * 6) })
    if (r.ok) { fill(7 * said.length); strike(BLOCKED * said.length); S.him = Math.max(1, S.him); slam('没错！'); hit('soft'); sfx.block() }
    else { missed.push(options); S.me -= UNBLOCKED + 2 * (said.length - 1); S.streak = 0; shot(L.art.attack); slam(r.slow ? '太慢！' : '听错了！', true); hit('hurt'); sfx.punch(.8) }
    bars(); await wait(r.ok ? 900 : 1500)
    if (S.me <= 0) break
  }
  if (!missed.length) return counter()
  shot(mood())
  show(h('p', { class: 'verdict bad' }, 'Listen to the difference.'),
    ...missed.map(pair => h('p', { class: 'row' }, ...pair.map(w => h('button', { class: 'alt', onclick: () => voice(w.id) }, zh(w.zh), ` ${w.py} = ${w.en}`)))),
    next(S.me <= 0 ? 'Hit the floor' : 'Next', S.me <= 0 ? lose : turn))
}

function finisher() {
  const f = L.finisher
  label('Finish him')
  shot(L.art.attack); hit(); sfx.bell()
  ask(f, [h('h2', {}, L.finish.ask)], 14, wait(300), async r => {
    if (r.kind !== 'crit' && r.kind !== 'weak') {
      S.me -= FINISHER_HURT; S.him = 25; S.streak = 0; bars(); hit('hurt'); slam('哎哟！', true); sfx.punch(1); await wait(800)
      show(h('p', { class: 'verdict bad' }, L.finish.miss), h('p', {}, '✓ ', zh(f.word), ` ${pretty(f.py.join(''))} = ${f.gloss}`),
        next(S.me <= 0 ? 'Hit the floor' : 'Get up', S.me <= 0 ? lose : turn, h('button', { class: 'alt', onclick: () => voice(f.id + '-word') }, 'Hear the word')))
      return
    }
    shot('proud'); show(h('p', { class: 'taunt' }, zh(f.pre + f.word + f.post)), h('p', {}, f.en))
    await voice(f.id + '-reply')
    shot(L.art.down); hit(); slam(L.finish.slam); sfx.punch(1.4); L.notebook ? sfx.rip() : sfx.clang(); await wait(1500)
    win()
  })
}

// ---- endings
function results(ending) {
  const ends = found(L), fresh = !ends.includes(ending), pay = ending === 'lose' ? 0 : fresh ? 60 : 30
  hero.money += pay; if (pay) hero.flags.won = true; keep(); music('town')
  if (fresh) { ends.push(ending); save(key('zp-ends'), ends) }
  const bad = [...S.seen].filter(([, v]) => v === 'bad').map(([l]) => l), n = S.seen.size, up = ending !== 'lose' && LEVELS[LEVELS.indexOf(L) + 1]
  return [h('p', { class: 'ending' }, h('b', {}, `${fresh ? 'New ending' : 'Ending'}: ${L.endings[ending]}`), ` ${ends.length} of ${total(L)} found.`, ends.length < total(L) ? L.perfect ? ' The rest take a wrong tone, a beating, or a perfect fight.' : ' The rest start with a wrong tone, or a beating.' : ' That’s all of them.'),
    pay > 0 && h('p', {}, `Prize money: ¥${pay}.`),
    S.fast > 0 && h('p', {}, `${S.fast} fast ${S.fast === 1 ? 'answer' : 'answers'}: +${S.sped} damage.`),
    h('p', {}, `${n - bad.length} of ${n} words clean. Best streak: ${S.best}.` + (bad.length ? ' These come up first in the rematch:' : '')), bad.length > 0 && words(bad),
    next('Back to town', town, h('button', { class: 'alt', onclick: () => start() }, 'Rematch'), up && h('button', { class: 'alt', onclick: () => start(up) }, `Next: ${up.name}`))]
}
function win() {
  screen('end'); label('K.O.')
  const f = L.fallout[S.fall], perfect = !f && L.perfect && ![...S.seen.values()].includes('bad'), w = perfect ? L.perfect : L.win
  shot(f?.art || (perfect && L.perfect.art) || L.art.win)
  voice(f ? S.fall + '-end' : `${L.id}-${perfect ? 'perfect' : 'win'}`)
  show(h('h2', {}, f ? f.title : w.title), spoken(f ? f.end : w.line), ...results(f ? S.fall : perfect ? 'perfect' : 'clean'))
}
function lose() {
  screen('end'); label('K.O.'); shot('flat'); sfx.bell()
  show(h('h2', {}, L.lose), ...results('lose'))
}

