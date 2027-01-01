// The parts of town where nobody is training: noodles, 雷总's contract, and the monkey.
import { pretty, reward, string, windowMs, dishPrice, menu } from './logic.js'
import { HELLO, DISHES, OWNER, FOLLOWUPS, DEAL, LEI, MONKEY, CHASE, CHASE_FAKES } from './story.js'
import { h, zh, show, wait, shot, preload, hit, slam, screen, tally, spoken, sayAs, next, opt, askFor, answerLine, echo, filled } from './ui.js'
import { sfx, voice, music } from './sound.js'
import { bank, hero, keep, learn, stat, isNew } from './hero.js'
import { town } from './town.js'
const pickOne = l => l[Math.floor(Math.random() * l.length)]
const good = k => k === 'crit' || k === 'weak'

// ---- the noodle shop: say it to eat it. You get what you said, not what you meant.
// Six dishes a visit, a different six next time. What he has eaten before costs more every time (hero.flags.ate counts), and a dish in his word bank is a review.
const MENU = 6, ate = d => hero.flags.ate?.[d.id] || 0, cost = d => dishPrice(d.price, ate(d)), own = d => bank.find(w => w.word === d.word)
let today = []
export function noodles(same) {
  if (same !== true || !today.length) today = menu(DISHES, hero.flags.ate || {}, MENU, hero.money, d => own(d) && !isNew(own(d)))
  screen('gym'); shot('n_owner'); music('town'); preload(['n_soup', 'n_mad', 'n_nap', 'n_eat']); voice('owner-hello'); tally(`¥${hero.money}`)
  show(spoken(['owner', ...HELLO]), hero.food && h('p', { class: 'dim' }, `You’re already full of ${hero.food.name}. Eating again replaces it.`),
    h('div', { class: 'picks menu' }, ...today.map(d => h('button', { class: 'pick', ...(cost(d) > hero.money ? { disabled: '' } : {}), onclick: () => order(d) }, h('b', {}, d.en.replace(/\.$/, '')), h('span', {}, d.does),
      h('span', { class: 'dim' }, `¥${cost(d)}`, ate(d) > 0 && ` · was ¥${d.price}, you’ve had it ${ate(d) === 1 ? 'once' : ate(d) + ' times'}`)))),
    h('p', { class: 'dim' }, 'The menu changes every visit. Order the same thing again and it costs more.'),
    next('Leave', town))
}
const again = () => noodles(true)
async function order(d) {
  const price = cost(d), w = own(d)
  const r = await askFor(d, [ate(d) > 0 && spoken(['owner', ...OWNER.again]), h('h2', {}, ate(d) ? `¥${price} now. Order it anyway, and say it clearly.` : 'Order it. He’s busy, so say it clearly.')], 20, ate(d) ? voice('owner-again') : undefined)
  if (w) learn(w, r.kind === 'trap' ? 'miss' : r.kind, 'tech', 1, r.fast)
  const eat = async (buff, name, does, art, title) => {
    // Then a question, by ear.
    const q = pickOne(FOLLOWUPS); shot('n_owner')
    const said = voice(q.id), mixed = q.say.map((s, i) => ({ s, i, x: Math.random() })).sort((a, b) => a.x - b.x), text = h('p', { class: 'taunt' }, 'He asks you something…')
    said.started.then(ok => { if (!ok || !opt.snd) text.replaceChildren(zh(q.ask[0])) })
    const got = await new Promise(go => show(text, h('div', { class: 'picks' }, ...mixed.map(m => h('button', { class: 'pick', onclick: () => go(m.i) }, zh(m.s[0])))), h('div', { class: 'row' }, h('button', { class: 'alt', onclick: () => voice(q.id) }, 'Hear it again'))))
    voice(`${q.id}-${got}`)
    const tip = got === 0
    if (tip) { buff = { ...buff, hp: (buff.hp || 0) + 5 }; sfx.coin() } else { shot('n_mad'); hit('soft'); sfx.dud() }
    show(h('p', {}, zh('老板', 'who'), zh(q.ask[0]), h('span', { class: 'en' }, ' ' + q.ask[2])), h('p', { class: 'verdict ' + (tip ? 'crit' : 'bad') }, `You said: “${q.say[got][1]}”`), h('p', {}, tip ? 'He throws in an egg. +5 health.' : 'He stares at you for a while.'),
      next('Eat', () => {
        hero.food = { ...buff, name, does }; keep(); shot(art); if (art === 'n_eat') sfx.slurp()
        show(h('h2', {}, title), h('p', {}, does + '. It lasts for your next fight.'), next('Back to town', town, h('button', { class: 'alt', onclick: again }, 'Order something else')))
      }))
  }
  const off = reward(r.fast).yuan // he likes a customer who knows what he wants
  if (good(r.kind)) {
    shot('logan'); show(filled(d, r.word || d.word, r.kind)); await Promise.all([voice(d.id + '-reply'), wait(800)])
    hero.money -= Math.max(0, price - off); hero.flags.ate = { ...hero.flags.ate, [d.id]: ate(d) + 1 }; if (off) slam(reward(r.fast).say); keep(); tally(`¥${hero.money}`); sfx.coin()
    if (r.kind === 'crit') { shot('n_owner'); await sayAs('owner', OWNER.good, 'owner-good'); return eat(d.buff, d.gloss, d.does, 'n_eat', `${d.word}, ${pretty(d.py.join(''))}. Exactly what you ordered.${off ? ` Fast, too: ¥${off} off.` : ''}`) }
    shot('n_mad'); await sayAs('owner', OWNER.weak, 'owner-weak', 1500)
    const half = Object.fromEntries(Object.entries(d.buff).map(([k, v]) => [k, Math.ceil(v / 2)]))
    return eat(half, `half a portion of ${d.gloss}`, `Half of: ${d.does}`, 'n_eat', `No tones, so he guessed. Half a portion. It’s ${pretty(d.py.join(''))}.`)
  }
  if (r.kind === 'trap') {
    const t = d.trap
    show(filled(d, t.word, 'bad'), h('p', {}, t.en)); await Promise.all([voice(d.id + '-trap'), wait(1000)])
    shot('n_mad'); hit('hurt'); slam('啊？', true); await Promise.all([voice(d.id + '-note'), wait(300)])
    hero.food = { ...t.buff, name: `“${t.gloss}”`, does: t.does }; keep(); shot(t.art || 'n_mad')
    return show(spoken(['owner', ...t.line]), h('p', { class: 'verdict bad' }, `You ordered “${t.gloss}”.`), h('p', {}, '✗ ', zh(t.word), ` ${pretty(t.py.join(''))} = ${t.gloss}`), h('p', {}, '✓ ', zh(d.word), ` ${pretty(d.py.join(''))} = ${d.gloss}`), h('p', {}, t.does + '.'), next('Back to town', town, h('button', { class: 'alt', onclick: again }, 'Try again')))
  }
  shot('n_mad'); hit('soft'); await sayAs('owner', OWNER.miss, 'owner-miss')
  show(h('p', { class: 'verdict bad' }, 'You get a glass of water.'), ...answerLine(d), next('Try again', again, h('button', { class: 'alt', onclick: town }, 'Leave hungry')))
}

// ---- 雷总: eight lines of polite business Chinese. The price moves with every one.
export function contract() {
  screen('gym'); shot('k_boss')
  show(h('h2', {}, 'Close 雷总’s contract'), h('p', {}, 'He runs the biggest fight gym in the city. He has eight questions and no patience. Every good answer raises the price, every bad one cuts it, and three bad ones get you thrown out.'), h('p', {}, 'He asks out loud first. Formal business Chinese, no word list.'),
    next('Knock', deal, h('button', { class: 'alt', onclick: town }, 'Not today')))
}
async function deal() {
  music('mountain'); preload(['k_stare', 'k_frown', 'k_wow', 'k_pitch', 'k_laugh', 'k_out'])
  let price = 20000, bad = 0, clean = 0, fast = 0, sped = 0
  const show$ = () => tally(`¥${price.toLocaleString()} · ${'✗'.repeat(bad)}${'·'.repeat(3 - bad)}`)
  for (const d of DEAL) {
    show$(); shot('k_stare')
    const r = await askFor(d, [h('p', { class: 'taunt' }, zh('雷总', 'who'), zh(d.ask[0])), h('p', { class: 'en' }, d.ask[2])], 24 * (1 + stat('speed') / 200), voice(d.id + '-ask'))
    const t = r.kind === 'trap' && d.trap
    if (good(r.kind) || t) { shot('k_pitch'); show(filled(d, t ? t.word : d.word, t ? 'bad' : r.kind), h('p', {}, t ? t.en : d.en)); await Promise.all([voice(d.id + (t ? '-trap' : '-reply')), wait(900)]) }
    if (r.kind === 'crit') { const { say, price: more } = reward(r.fast); price += 8000 + more; clean++; if (more) { fast++; sped += more } shot('k_wow'); slam(`${say}+¥${(8000 + more).toLocaleString()}`); sfx.coin(); voice('lei-good') } else if (r.kind === 'weak') { price += 1000; shot('k_frown'); voice('lei-weak') } else { price -= 6000; bad++; shot('k_frown'); hit('hurt'); slam('-¥6,000', true); sfx.dud(); voice(t ? d.id + '-note' : 'lei-miss') }
    show$()
    const re = r.kind === 'crit' ? LEI.good : r.kind === 'weak' ? LEI.weak : t ? t.line : LEI.miss
    await new Promise(go => show(spoken(['lei', ...re]), t && h('p', {}, '✗ ', zh(t.word), ` ${pretty(t.py.join(''))} = ${t.gloss}`), ...answerLine(d), next('Go on', go)))
    if (bad === 3) { shot('k_out'); slam('滚！', true); sfx.punch(1); voice('lei-out'); return show(spoken(['lei', ...LEI.out]), h('h2', {}, 'He had you thrown out. His assistant slipped on the way.'), next('Try again', deal, h('button', { class: 'alt', onclick: town }, 'Back to town'))) }
  }
  const first = !hero.flags.deal, pay = Math.round(price / (first ? 500 : 1500)), best = price > (hero.flags.deal || 0)
  hero.money += pay; if (best) hero.flags.deal = price; keep(); shot('k_laugh'); hit(); slam('成交！'); sfx.up(); music('town'); tally('')
  await sayAs('lei', LEI.done, 'lei-done')
  show(h('h2', {}, `Signed at ¥${price.toLocaleString()}.`), h('p', {}, `${clean} of 8 lines clean. Your cut today: ¥${pay}.`, best && !first && ' That’s your best deal yet.', price < 84000 && ' A perfect meeting is worth ¥84,000, more if you’re fast.'), fast > 0 && h('p', {}, `${fast} fast ${fast === 1 ? 'answer' : 'answers'} added ¥${sped.toLocaleString()} to the price.`), next('Back to town', town, h('button', { class: 'alt', onclick: deal }, 'Renegotiate')))
}

// ---- the monkey: 丝雨 calls the way over the phone, you run it
export function chase() {
  screen('gym'); shot('c_monkey')
  show(h('h2', {}, 'A monkey has your glasses'), h('p', {}, 'Without them you can’t see a thing. 丝雨 can. She shouts the way up the mountain: 左 zuǒ, 右 yòu, 跳 tiào to jump and 低头 dītóu to duck.'), h('p', {}, 'Hear the whole call, then play it back with the arrows, up for jump and down for duck. She’s also filming, so not everything she says is for you. Four wrong moves and he’s gone.'),
    next('Run', run, h('button', { class: 'alt', onclick: town }, 'Not today')))
}
async function run() {
  music('fight'); preload(['c_run', 'c_duck', 'c_leap', 'c_bonk', 'c_fall', 'c_chase', 'c_roof', 'c_angry', 'c_back'])
  shot('c_chase'); await sayAs('siyu', MONKEY.start, 'monkey-start')
  let gap = 60, wrong = 0
  const show$ = () => tally(`${gap} m behind · ${'♥'.repeat(4 - wrong)}${'♡'.repeat(wrong)}`)
  for (const [i, n] of [1, 2, 2, 3, 3, 4, 4, 5].entries()) {
    show$(); shot(i % 2 ? 'c_run' : 'c_chase')
    const seq = string(CHASE, i > 2 ? CHASE_FAKES : [], n, Math.random, .45)
    const r = await echo({ seq, ms: windowMs(2, n, 200 + stat('speed') * 6) }), last = seq.filter(c => c.dir).at(-1).dir
    if (r.ok) { gap = Math.max(0, gap - 10); shot(last === 'down' ? 'c_duck' : last === 'up' ? 'c_leap' : 'c_run'); hit('soft'); slam(['好！', '快！', '跑！'][i % 3]); sfx.block(); await wait(850) }
    else { gap += 5; wrong++; shot(wrong % 2 ? 'c_bonk' : 'c_fall'); hit('hurt'); slam('哎哟！', true); sfx.punch(1); await wait(1700) }
    if (wrong === 4) { show$(); shot('c_monkey'); await sayAs('siyu', MONKEY.lost, 'monkey-lost'); return show(h('h2', {}, 'He got away. He looks good in them, too.'), next('Run again', run, h('button', { class: 'alt', onclick: town }, 'Back to town'))) }
  }
  tally('The roof'); shot('c_roof'); music('mountain')
  for (const l of MONKEY.trade) for (let ok = false; !ok;) {
    const r = await askFor(l, [h('h2', {}, l.id === 'm-xiangjiao' ? 'He’s on the temple roof. Offer him a deal.' : 'He takes the banana. He keeps the glasses. Be firm.')], 22)
    const t = r.kind === 'trap'; ok = good(r.kind)
    if (ok || t) { shot('c_point'); show(filled(l, t ? l.trap.word : l.word, t ? 'bad' : r.kind), h('p', {}, t ? l.trap.en : l.en)); await Promise.all([voice(l.id + (t ? '-trap' : '-reply')), wait(700)]) }
    if (ok) { sfx.coin(); shot('c_roof'); continue }
    shot('c_angry'); hit('hurt'); sfx.punch(.6); if (t) voice(l.id + '-note')
    await new Promise(go => show(t ? spoken(['siyu', ...l.trap.line]) : h('p', { class: 'verdict bad' }, 'He has no idea what you’re saying.'), t && h('p', {}, '✗ ', zh(l.trap.word), ` ${pretty(l.trap.py.join(''))} = ${l.trap.gloss}`), ...answerLine(l), next('Try again', go)))
  }
  const first = !hero.flags.monkey
  hero.flags.monkey = (hero.flags.monkey || 0) + 1; if (first) hero.money += 80; keep(); shot('c_back'); hit(); slam('拿回来了！'); sfx.up(); music('town'); tally('')
  await wait(900)
  show(h('h2', {}, first ? 'An old man with chopsticks plucked them out of the air.' : 'Glasses back. The monkey waves.'), h('p', {}, first ? 'He says you run well and listen badly, and that he can fix one of those. 白师父 is now waiting on the summit. 丝雨’s video made ¥80.' : `${wrong ? wrong + ' wrong moves' : 'Not one wrong move'} this time.`), next('Back to town', town, h('button', { class: 'alt', onclick: run }, 'Again')))
}
