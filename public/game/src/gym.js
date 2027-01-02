// Training. Every workout is a different way of remembering words, and only words that were due make him stronger.
import { pace, pretty, reward, string, windowMs } from './logic.js'
import { TIELAN, BAI, MOVES, shortCalls, COMPASS, COMPASS_FAKES } from './story.js'
import { h, zh, show, read, save, wait, shot, preload, hit, slam, screen, tally, spoken, sayAs, next, words, opt, askFor, answerLine, echo, mark, filled } from './ui.js'
import { sfx, voice, music } from './sound.js'
import { bank, hero, keep, learn, choose, chooseFrom, source, wordsOf, isDue, inApp, isNew, stat, STAT, dueCount, newLeft, strength } from './hero.js'
import { town } from './town.js'

let T // this session: { before, log: [[word, kind, fresh]], fast: how many fast answers, yuan and points: what they earned }
function begin(song = 'gym') { T = { before: { ...hero.xp }, money: hero.money, log: new Map(), fast: 0, bolts: 0, yuan: 0, points: 0 }; screen('gym'); music(song) }
const note = (w, kind, stats, worth, fast) => { const r = learn(w, kind, stats, worth, fast); if (fast) T.fast++; if (fast === 2) T.bolts++; T.yuan += r.extra.yuan; T.points += r.extra.points; if (!T.log.has(w)) T.log.set(w, [kind, r.fresh]); return r }
const bareWord = w => ({ ...w, pre: '', post: '', en: w.gloss })
const good = k => k === 'crit' || k === 'weak'

function ready(art, title, lines, go, label = 'Start') {
  screen('gym'); shot(art)
  show(h('h2', {}, title), ...lines.filter(Boolean).map(l => h('p', {}, l)), next(label, go, h('button', { class: 'alt', onclick: town }, 'Not today')))
}
const from = () => source() ? `Words from ${source().title}. Change that at the gym door.` : 'Words from everything you’re learning.'
// New words get one look before anyone hits you with them.
const preview = ws => { const n = ws.filter(isNew); return n.length ? new Promise(go => show(h('h2', {}, n.length === 1 ? 'One new word. Take a good look.' : `${n.length} new words. Take a good look.`), words(n), next('Got it', go))) : null }

// lesson: Lantern sent him here from a lesson, so that is the way out.
function cooldown(title, art, again, extra, lesson) {
  screen('gym'); shot(art); music('town')
  const log = [...T.log], fresh = log.filter(([, [, f]]) => f).length, bad = log.filter(([, [k]]) => k !== 'crit').map(([w]) => w)
  const gains = Object.keys(STAT).filter(k => hero.xp[k] - T.before[k] > .04)
  if (gains.length) sfx.up()
  show(h('h2', {}, title), extra,
    gains.length ? h('p', { class: 'gains' }, ...gains.map(k => h('span', {}, `${STAT[k][1]} +${(hero.xp[k] - T.before[k]).toFixed(1)}`)), hero.money > T.money && h('span', {}, `¥${hero.money - T.money}`)) : h('p', {}, log.some(([, [k]]) => k !== 'crit') ? 'No gains. Words only count when you get them right.' : 'No gains: none of those words were due. That was a warm-up.'),
    T.fast > 0 && h('p', {}, `${T.fast} fast ${T.fast === 1 ? 'answer' : 'answers'}`, T.bolts > 0 && [` (${T.bolts} `, zh('闪电'), ')'], T.yuan ? ` earned ¥${T.yuan} and ${T.points.toFixed(1)} points of that.` : ', but none were due, so no bonus.'),
    gains.length > 0 && fresh < log.length && h('p', { class: 'dim' }, `${log.length - fresh} of the ${log.length} words weren’t due yet, so they only counted as a warm-up.`),
    bad.length > 0 && h('p', {}, 'These come back in ten minutes, or tomorrow if only the tones were missing:'), bad.length > 0 && words(bad),
    h('p', { class: 'dim' }, dueCount() ? `${dueCount()} words still due today.` : newLeft() ? `Nothing left to review. ${newLeft()} new words available today.` : 'Everything’s done for today. Go eat something.'),
    lesson ? next('Back to the lesson', () => { location.href = '/#/home' }, h('button', { class: 'alt', onclick: () => again() }, 'Another round'), h('button', { class: 'alt', onclick: town }, 'Back to town'))
      : next('Back to town', town, h('button', { class: 'alt', onclick: () => again() }, 'Another round')))
}

// ---- 沙袋: a minute of words he already knows, as fast as they come
// focus: one unit's words, sent over from a Lantern lesson (see main.js). All of them, due or not, and the result goes back in zp-done.
export function bag(focus) {
  const f = focus?.words ? focus : null, mine = f && wordsOf(f.words), secs = f ? Math.max(60, mine.length * 6) : 60, due = f && mine.filter(isDue).length
  ready('bag_ready', f ? `Heavy bag: ${f.title}` : 'Heavy bag', f ? [`The ${mine.length} words from “${f.title}”, ${secs} seconds. English comes up, you type the Chinese, and he hits the bag.`, due ? `${due} of them are due or new, so they build him. ${due < mine.length ? 'The rest are a warm-up.' : 'Tones make it a clean punch.'}` : 'None of them are due yet, so this is a warm-up: no gains, just reps.']
    : ['One minute. English comes up, you type the Chinese, and he hits the bag. These are words you mostly know, so go fast.', 'Speed goes up. Tones make it a clean punch.', from()], async () => {
    begin(); preload(['bag_jab', 'bag_hook'])
    const ws = f ? choose({ n: mine.length, fresh: 99, only: w => mine.includes(w) }) : chooseFrom({ lo: 55, n: 24, fresh: Math.min(10, newLeft()) })
    let left = secs, hits = 0, run = 0, tried = 0
    for (const w of ws) {
      if (left <= 0) break
      tally(`${hits} hits · ${Math.ceil(left)}s`); shot('bag_ready')
      const t0 = performance.now(), r = await askFor({ ...bareWord(w), en: `${w.gloss} · starts with ${w.py[0][0]}` }, [], Math.min(left, 12))
      if (opt.time) left -= (performance.now() - t0) / 1000
      if (r.kind === 'slow' && left <= .5) break
      note(w, r.kind === 'trap' ? 'miss' : r.kind, 'speed', .5, r.fast); tried++
      if (good(r.kind)) {
        hits++; run = r.kind === 'crit' ? run + 1 : 0; shot(run > 2 && run % 3 === 0 ? 'bag_hook' : 'bag_jab'); hit(r.kind === 'crit' ? '' : 'soft'); sfx.thud(r.kind === 'crit' ? 1 : .5); voice(w.id + '-word')
        if (run > 2 && run % 3 === 0) slam(`${run}连！`); else if (r.fast) slam(reward(r.fast).say)
        show(h('p', { class: 'say' }, zh(w.word), ` ${pretty(w.py.join(''))}`), r.kind === 'weak' && h('p', { class: 'dim' }, 'Right word, but the tones were off or missing.')); await wait(r.kind === 'crit' ? 520 : 1300)
      } else { run = 0; sfx.dud(); show(h('p', { class: 'verdict bad' }, r.kind === 'slow' ? 'Skip it.' : 'Whiff.'), ...answerLine(w)); voice(w.id + '-word'); await wait(2400) }
    }
    sfx.bell(); hero.flags.bag = Math.max(hero.flags.bag || 0, hits); keep()
    if (f) { const was = read('zp-done', []); save('zp-done', [...(Array.isArray(was) ? was : []), { id: f.id, t: Date.now(), n: hits, of: tried }]); try { localStorage.removeItem('zp-focus') } catch { /* private window */ } }
    cooldown(`${hits} ${hits === 1 ? 'hit' : 'hits'} in ${secs === 60 ? 'a minute' : secs + ' seconds'}.`, 'bag_hook', () => bag(f), h('p', {}, f ? `${hits} of the ${tried} you got to, from “${f.title}”.` : `Best round: ${hero.flags.bag}.`), f && inApp)
  })
}

// ---- 举重: four shaky words, three sets, less help every set
export function lift() {
  ready('lift_floor', 'Deadlift to press', ['Four words you’re shaky on, three sets. First set you copy the word, second set you get a sentence, third set you’re on your own with only the English.', 'Power goes up. Only the last set counts.', from()], async () => {
    begin(); preload(['lift_half', 'lift_up'])
    const ws = chooseFrom({ lo: 20, hi: 62, n: 4 }), SETS = [['60 kg', 'lift_floor'], ['100 kg', 'lift_half'], ['140 kg', 'lift_up']]
    let ups = 0
    for (const [s, [kg, art]] of SETS.entries()) for (const [i, w] of (s ? [...ws].sort(() => Math.random() - .5) : ws).entries()) {
      tally(`Set ${s + 1} of 3 · ${kg} · rep ${i + 1}`); shot('lift_floor')
      if (!s) { show(words([w]), h('p', { class: 'say' }, zh(w.pre + w.word + w.post)), h('p', { class: 'en' }, w.en)); await Promise.all([voice(w.id + '-word'), wait(2600)]) }
      const r = await askFor(s === 1 ? w : bareWord(w), [h('h2', {}, s ? s === 1 ? w.alone ? 'Same word, without looking.' : 'Same word, in a sentence.' : 'No help. All you.' : 'Now you.')], [15, 18, 15][s])
      const ok = good(r.kind)
      if (s === 2) note(w, r.kind === 'trap' ? 'miss' : r.kind, 'power', 1.6, r.fast)
      if (ok) { shot(art); hit('soft'); sfx.thud(.5 + s * .25); if (s === 2) { ups++; slam(reward(r.fast).say || '起！'); sfx.clang() } show(h('p', { class: 'say' }, zh(w.word), ` ${pretty(w.py.join(''))}`)); await Promise.all([voice(s === 1 ? w.id + '-line' : w.id + '-word'), wait(800)]) }
      else { shot('lift_floor'); hit('hurt'); slam('掉了！', true); sfx.clang(); show(h('p', { class: 'verdict bad' }, 'Dropped it.'), ...answerLine(w)); await Promise.all([voice(w.id + '-word'), wait(2600)]) }
    }
    cooldown(ups === 4 ? 'All four locked out overhead.' : `${ups} of 4 locked out at 140.`, ups > 1 ? 'lift_up' : 'lift_half', lift)
  })
}

// ---- 跑步: words in his earbuds, meanings on screen, faster every time he gets one
export function run() {
  ready('run_easy', 'Run along the bay', ['Twelve words in your earbuds, nothing written down. Pick what each one means. Every right answer speeds you up; a wrong one gives you a stitch.', 'Stamina goes up. Keys 1 to 4 work too.', from()], async () => {
    begin('town'); preload(['run_fast', 'run_dead'])
    const ws = chooseFrom({ lo: 45, n: 12 })
    await preview(ws)
    let roll = 0, metres = 0
    for (const [i, w] of ws.entries()) {
      tally(`${i + 1} of 12 · ${(metres / 1000).toFixed(1)} km`); shot(roll > 3 ? 'run_fast' : 'run_easy')
      const wrong = bank.filter(b => b.word !== w.word && b.gloss !== w.gloss).map(b => ({ b, x: Math.random() + Math.abs(b.level - w.level) })).sort((a, b) => a.x - b.x).slice(0, 3).map(o => o.b)
      const secs = Math.max(3.5, 8 - roll * .6) * (1 + stat('speed') / 200), { o: pickd, fast } = await meaning(w, [w, ...wrong].map(o => ({ o, x: Math.random() })).sort((a, b) => a.x - b.x).map(o => o.o), secs)
      const ok = pickd === w, quick = ok ? fast : 0
      note(w, ok ? 'crit' : 'miss', 'stamina', .8, quick)
      if (ok) { roll++; metres += 300 + roll * 40; hit('soft'); if (quick) slam(reward(quick).say); sfx.step(); show(h('p', { class: 'say' }, zh(w.word), ` ${pretty(w.py.join(''))}`), h('p', { class: 'en' }, w.gloss)); await wait(850) }
      else { roll = 0; metres += 150; shot('run_dead'); hit('hurt'); sfx.dud(); show(h('p', { class: 'verdict bad' }, pickd ? `Not “${pickd.gloss}”.` : 'Too slow.'), ...answerLine(w)); voice(w.id + '-word'); await wait(2600) }
    }
    const km = +(metres / 1000).toFixed(1); hero.flags.run = Math.max(hero.flags.run || 0, km); keep()
    cooldown(`${km} km.`, roll > 3 ? 'run_fast' : 'run_dead', run, h('p', {}, km < 4 ? 'A grandmother passed you. Twice.' : `Longest run: ${hero.flags.run} km.`))
  })
}
// Resolves { o: the one picked, fast }.
function meaning(w, options, secs) {
  return new Promise(done => {
    let over = false, left = secs, timer, timed = opt.time
    const bar = h('b'), clk = h('div', { id: 'clock' }, bar), text = h('p', { class: 'taunt' }, '…')
    const end = r => { if (over) return; over = true; clearInterval(timer); removeEventListener('keydown', keys); done({ o: r, fast: timed && opt.time ? pace('hear', secs - left) : 0 }) }
    const keys = e => { if (!e.repeat && options[e.key - 1]) { e.preventDefault(); end(options[e.key - 1]) } }
    addEventListener('keydown', keys)
    show(opt.time && clk, text, h('div', { class: 'picks menu' }, ...options.map((o, i) => h('button', { class: 'pick', onclick: () => end(o) }, h('span', {}, h('small', {}, `${i + 1}  `), o.gloss)))), h('div', { class: 'row' }, h('button', { class: 'alt', onclick: () => voice(w.id + '-word') }, 'Hear it again')))
    const said = voice(w.id + '-word')
    said.started.then(heard => { if (!heard || !opt.snd) text.replaceChildren(zh(w.word)); else text.textContent = 'What did you hear?' })
    said.then(() => { if (over) return; timer = setInterval(() => { if (!opt.time) timed = false; if (document.hidden || !opt.time) return; left -= .1; bar.style.transform = `scaleX(${Math.max(0, left / secs)})`; clk.classList.toggle('late', left < 2); if (left <= 0) end(null) }, 100) })
  })
}

// ---- 摔跤: put the sentence in order to finish the takedown
// Resolves { kind, fast }; only a first try can be fast.
function build(w, secs) {
  return new Promise(done => {
    const mixed = w.tiles.map((t, i) => ({ t, i, x: Math.random() })).sort((a, b) => a.x - b.x)
    if (mixed.every((m, i) => m.t === w.tiles[i])) mixed.reverse()
    const put = [], row = h('p', { class: 'say build' }), bar = h('b'), clk = h('div', { id: 'clock' }, bar)
    let over = false, left = secs, tries = 0, timed = opt.time
    const end = r => { if (over) return; over = true; clearInterval(timer); removeEventListener('keydown', keys); done({ kind: r, fast: r === 'crit' && timed && opt.time ? pace('build', secs - left, mixed.length) : 0 }) }
    const draw = () => { row.replaceChildren(...put.map(m => zh(m.t)), '□'.repeat(mixed.length - put.length)); mixed.forEach(m => { m.b.disabled = put.includes(m) }) }
    const add = m => {
      if (over || put.includes(m)) return
      put.push(m); sfx.tick(); draw()
      if (put.length < mixed.length) return
      if (put.map(p => p.t).join('') === w.tiles.join('')) return end(tries ? 'weak' : 'crit')
      if (++tries === 2) return end('miss')
      // Keep the part that was right and hand back the rest.
      const good = put.findIndex((p, i) => p.t !== w.tiles[i]); put.length = good; sfx.dud(); hit('soft'); slam('不对！', true); draw()
    }
    const undo = () => { if (put.length) { put.pop(); draw() } }
    mixed.forEach((m, i) => { m.b = h('button', { class: 'tile', onclick: () => add(m) }, h('small', {}, i + 1), zh(m.t)) })
    const keys = e => { if (e.metaKey || e.ctrlKey || e.repeat) return; if (e.key === 'Backspace') { e.preventDefault(); undo() } else if (mixed[e.key - 1]) { e.preventDefault(); add(mixed[e.key - 1]) } }
    addEventListener('keydown', keys)
    show(opt.time && clk, h('p', {}, w.en), row, h('div', { class: 'tiles' }, ...mixed.map(m => m.b), h('button', { class: 'tile undo', onclick: undo }, '⌫')))
    draw()
    const timer = setInterval(() => { if (!opt.time) timed = false; if (document.hidden || !opt.time) return; left -= .1; bar.style.transform = `scaleX(${Math.max(0, left / secs)})`; clk.classList.toggle('late', left < 6); if (left <= 0) end('slow') }, 100)
  })
}
export function wrestle() {
  ready('mat_stance', 'Wrestling', ['Four sentences in pieces. Put each one in order, with the number keys or by tapping, before the dummy gets away.', 'Technique goes up. One wrong try is fine; the second loses the hold.', from()], async () => {
    begin(); preload(['mat_shot', 'mat_pin'])
    const ws = chooseFrom({ lo: 15, hi: 80, n: 4, only: w => w.tiles })
    let pins = 0
    for (const [i, w] of ws.entries()) {
      tally(`Takedown ${i + 1} of 4`); shot('mat_stance')
      const { kind: k, fast } = await build(w, 22 + w.tiles.length * 3 + stat('speed') / 10)
      note(w, k, 'tech', 1.5, fast)
      if (good(k)) { pins++; shot('mat_shot'); hit('soft'); sfx.thud(.8); show(h('p', { class: 'say' }, zh(w.pre + w.word + w.post)), h('p', { class: 'en' }, w.en)); await Promise.all([voice(w.id + '-line'), wait(1000)]); shot('mat_pin'); hit(); slam(reward(fast).say || '压住！'); sfx.thud(1); await wait(900) }
      else { hit('hurt'); sfx.dud(); slam('跑了！', true); await new Promise(go => { show(h('p', { class: 'verdict bad' }, 'It slipped out. It’s a dummy.'), h('p', { class: 'say' }, zh(w.pre + w.word + w.post)), h('p', { class: 'py' }, w.sp), h('p', { class: 'en' }, w.en), next('Reset', go)); voice(w.id + '-line') }) }
    }
    cooldown(pins === 4 ? 'Four for four. The dummy respects you now.' : `${pins} of 4 takedowns.`, pins ? 'mat_pin' : 'mat_stance', wrestle)
  })
}

// ---- 方向: eight directions by ear. Not review words, so it pays a little and builds nothing.
export function compass() {
  screen('gym'); shot('tl_ready')
  show(h('h2', {}, 'Compass pads'), h('p', {}, '铁兰 calls a direction and you hit that side: north is up. First the main four, then all eight, then two at a time, with words mixed in that only sound like a direction. Leave those alone.'),
    h('p', { class: 'dim' }, 'Tap the pad, or use the keys around S: Q W E, A D, Z X C. Chinese puts east and west first: 东南 is southeast. Tap one to hear it.'),
    h('ul', { class: 'words calls' }, ...COMPASS.map(c => h('li', {}, h('button', { onclick: () => voice(c.id) }, h('b', { lang: 'zh' }, c.zh.slice(0, -1)), h('span', {}, c.py), h('span', { class: 'en' }, `${mark(c.dir)} ${c.en}`))))),
    next('Start', async () => {
      begin('fight'); preload(['tl_swing', 'tl_nod'])
      let clean = 0, fooled = 0, was
      const missed = new Set()
      for (let i = 0; i < 15; i++) {
        tally(`${i + 1} of 15 · ${clean} clean`); shot('tl_ready')
        const pool = i < 4 ? COMPASS.slice(0, 4) : COMPASS, n = i < 10 ? 1 : 2
        let seq
        do seq = string(pool, n > 1 ? COMPASS_FAKES : [], n, Math.random, .6); while (n === 1 && seq[0] === was) // never the same call twice running
        was = seq[0]
        const r = await echo({ seq, compass: true, ms: (i < 4 ? 2200 : 2600) + 700 * (n - 1) + stat('speed') * 6, onReady: () => shot('tl_swing') })
        if (r.ok) { clean++; slam('好！'); hit('soft'); sfx.block(); await wait(700) }
        else { seq.forEach(c => missed.add(c)); if (seq.some(c => !c.dir)) fooled++; hit('hurt'); slam(r.slow ? '太慢！' : '砰！', true); sfx.punch(.8); await wait(1800) }
      }
      const pay = Math.floor(clean / 3), best = Math.max(hero.flags.compass || 0, clean)
      hero.money += pay; hero.flags.compass = best; keep(); sfx.bell(); music('town'); shot(clean > 10 ? 'tl_nod' : 'flat')
      show(h('h2', {}, `${clean} of 15 clean.`), h('p', {}, clean > 12 ? 'You could work for a map company.' : clean > 7 ? 'You’d get there. Eventually. By way of Mongolia.' : 'Do not go hiking alone.', ` Best: ${best}.`, pay > 0 && ` She tosses you ¥${pay}.`),
        fooled > 0 && h('p', { class: 'dim' }, zh('东西'), ' on its own means “stuff”. Not every word with a direction in it is one.'),
        missed.size > 0 && h('p', {}, 'The ones you missed:'), missed.size > 0 && h('ul', { class: 'words calls' }, ...[...missed].map(c => h('li', {}, h('button', { onclick: () => voice(c.id) }, h('b', { lang: 'zh' }, c.zh.slice(0, -1)), h('span', {}, c.py), h('span', { class: 'en' }, c.dir ? `${mark(c.dir)} ${c.en}` : c.en))))),
        next('Back to town', town, h('button', { class: 'alt', onclick: compass }, 'Another round')))
    }, h('button', { class: 'alt', onclick: town }, 'Not today')))
}

// ---- 铁兰: the words you keep losing, tones or nothing, with pads coming at your head
export const FEE = 20
// The map draws her five words first, to say where they come from, and hands them over; on its own she draws them here.
export const champWords = () => choose({ hi: 42, n: 5 })
export function champ(ws) {
  ws = Array.isArray(ws) ? ws : champWords()
  ready('tl_ready', '铁兰, the champ', ['Five of the words you keep forgetting. She wants the tones too. After each word she swings the pads and calls the sides: play them back in order.', `Three mistakes and she sends you home. Counts double, for power and speed. ¥${FEE} a session.`], async () => {
    if (hero.money < FEE) return show(h('p', {}, `She holds out a hand. You have ¥${hero.money}. Every word you get right on the bag earns ¥2.`), next('Back to town', town))
    hero.money -= FEE; keep(); begin('fight'); T.money = hero.money; preload(['tl_swing', 'tl_nod'])
    await preview(ws); await sayAs('tielan', TIELAN.start, 'tielan-start', 700)
    let hearts = 3, clean = 0
    const lose = () => { hearts--; tally('♥'.repeat(hearts) + '♡'.repeat(3 - hearts)) }
    tally('♥♥♥')
    for (const [i, w] of ws.entries()) {
      shot('tl_ready')
      const r = await askFor(w, [h('p', { class: 'dim' }, `“${w.gloss}”`)], 18 * (1 + stat('speed') / 200))
      note(w, r.kind === 'trap' ? 'miss' : r.kind, ['power', 'speed'], 2.5, r.fast)
      if (r.kind === 'crit') { clean++; hit(); slam(reward(r.fast).say || '啪！'); sfx.thud(1); shot('tl_nod'); show(filled(w, w.word, 'crit')); await Promise.all([voice(w.id + '-word'), wait(700)]) }
      else {
        const k = r.kind === 'weak' ? 'tones' : 'miss'
        lose(); shot('tl_swing'); hit('hurt'); sfx.punch(.8); await sayAs('tielan', TIELAN[k], 'tielan-' + k, 500)
        await new Promise(go => { show(h('p', { class: 'verdict bad' }, k === 'tones' ? 'Right word. She doesn’t do half credit.' : 'Wrong word.'), ...answerLine(w), next('Again', go)); voice(w.id + '-word') })
        if (!hearts) break
      }
      const n = Math.min(4, 2 + Math.floor(i / 2)), seq = string(shortCalls('tielan'), [], n)
      shot('tl_ready')
      const p = await echo({ seq, ms: windowMs(3, n, stat('speed') * 6), onReady: () => shot('tl_swing') })
      if (p.ok) { slam('好！'); hit('soft'); sfx.block(); await wait(750) } else { lose(); hit('hurt'); slam('砰！', true); sfx.punch(1); await wait(1400); if (!hearts) break }
    }
    if (hearts) { hero.flags.champ = (hero.flags.champ || 0) + 1; keep(); shot('tl_nod'); await sayAs('tielan', TIELAN.good, 'tielan-good'); return cooldown('You’re still standing. For her, that’s a compliment.', 'tl_nod', champ) }
    shot('tl_swing'); await sayAs('tielan', TIELAN.fail, 'tielan-fail'); cooldown(`${clean} of 5 before the lights went out.`, 'flat', champ)
  })
}

// ---- 白师父: hard words by ear. No pinyin, no English, nothing to read until you have heard it
export const masterWords = () => choose({ hi: 40, n: 5, only: w => w.level >= 4 && !w.alone }) // he says a whole sentence, so the word needs one
export function master(ws) {
  ws = Array.isArray(ws) ? ws : masterWords()
  const move = MOVES.find(m => !hero.moves.includes(m.id))
  ready('b_pose', '白师父, on the summit', ['Five hard sentences, out loud, with a hole where the word goes. No English until you answer. Press Hear it again as often as you like, but the clock doesn’t stop.', move ? 'Get four and he teaches you a secret technique: an idiom you can use once in every fight.' : 'You know all his techniques. He’s only here for the company.'], async () => {
    begin('mountain'); preload(['b_face', 'b_sit', 'b_air'])
    await preview(ws); shot('b_pose'); await sayAs('bai', BAI.start, 'bai-start', 1500)
    let right = 0
    for (const [i, w] of ws.entries()) {
      tally(`${i + 1} of 5`); shot('b_face')
      // He says the whole sentence. It is on screen with the word missing.
      const again = h('button', { class: 'alt', onclick: () => voice(w.id + '-line') }, 'Hear it again')
      const r = await askFor({ ...w, en: '' }, [again], 26 * (1 + stat('speed') / 200), voice(w.id + '-line'))
      note(w, r.kind === 'trap' ? 'miss' : r.kind, ['tech', 'stamina'], 2.5, r.fast)
      if (good(r.kind)) { right++; hit('soft'); if (r.fast) slam(reward(r.fast).say); sfx.block(); await sayAs('bai', BAI.good, 'bai-good', 300) } else { shot('b_sit'); hit('hurt'); sfx.punch(.5); await sayAs('bai', BAI.miss, 'bai-miss', 600) }
      await new Promise(go => show(h('p', { class: 'verdict ' + (good(r.kind) ? r.kind : 'bad') }, r.kind === 'crit' ? 'You heard it.' : r.kind === 'weak' ? 'You heard the word, not the tones.' : 'You heard something else.'), ...answerLine(w), next('Listen', go)))
    }
    if (right < 4) { await sayAs('bai', BAI.fail, 'bai-fail'); return cooldown(`${right} of 5. He goes back to his noodles.`, 'b_sit', master) }
    if (!move) { await sayAs('bai', BAI.done, 'bai-done', 2000); return cooldown(`${right} of 5. He nods and hands you a bowl.`, 'b_sit', master) }
    shot('b_pose'); await sayAs('bai', BAI.pass, 'bai-pass', 1700); await teach(move)
    cooldown(`${right} of 5. New technique: ${move.word}`, 'b_air', master, h('p', {}, 'You can use it once in every fight.'))
  })
}
async function teach(m) {
  await new Promise(go => { show(h('h2', {}, 'Secret technique'), words([m]), h('p', {}, `Word for word: ${m.lit}. In a fight: `, zh(m.pre + m.word + m.post)), h('p', { class: 'en' }, m.en), next('I’ve got it', go)); voice(m.id + '-word') })
  for (let ok = false; !ok;) {
    const r = await askFor(m, [h('h2', {}, `Now you: “${m.lit}”`)], 40)
    ok = good(r.kind)
    if (!ok) { sfx.dud(); await new Promise(go => { show(h('p', { class: 'verdict bad' }, 'Not yet.'), ...answerLine(m), next('Again', go)); voice(m.id + '-word') }) }
  }
  hero.moves.push(m.id); keep(); shot('b_air'); hit(); slam(m.word); sfx.punch(1.2); await Promise.all([voice(m.id + '-reply'), wait(1500)])
}
