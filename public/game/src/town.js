// 新海: the map, what each place offers, and how he's doing.
import { LEVELS } from './levels/index.js'
import { MOVES } from './story.js'
import { $, h, zh, show, shot, screen, next } from './ui.js'
import { sfx, music } from './sound.js'
import { hero, stat, level, idle, STAT, STATS, GOAL, WAKE, dueCount, newLeft } from './hero.js'
import { start, found, total } from './fight.js'
import { bag, run, lift, wrestle, champ, master, FEE } from './gym.js'
import { noodles, contract, chase } from './scenes.js'

// at: where the pin sits on the map, in percent
const PLACES = [
  { id: 'gym', zh: '拳馆', en: 'Gym', at: [46, 50], art: 'bag_ready', about: 'Where your reviews turn into muscle.', acts: () => [
    ['沙袋', 'Heavy bag', 'Easy', 'Words you know, fast. Speed.', bag], ['跑步', 'Running', 'Easy', 'Words in your earbuds. Stamina.', run], ['举重', 'Lifting', 'Medium', 'Shaky words, three sets. Power.', lift], ['摔跤', 'Wrestling', 'Medium', 'Build sentences. Technique.', wrestle],
    ['铁兰', 'The champ', 'Hard', `Words you keep forgetting, with tones, while she swings at you. ¥${FEE}.`, champ]] },
  { id: 'noodles', zh: '面馆', en: 'Noodles', at: [13, 68], art: 'n_shop', about: 'Order in Chinese. You get what you said.', acts: () => [['吃饭', 'Eat', 'Easy', `A meal helps in your next fight. You have ¥${hero.money}.`, noodles]] },
  { id: 'garage', zh: '车库', en: 'Garage', at: [80, 74], art: 'four', about: 'Rex’s people are waiting.', acts: () => LEVELS.map((l, i) => [l.zh, l.name, ['Easy', 'Medium', 'Hard'][i], `${l.pitch} ${found(l).length} of ${total(l)} endings.`, () => start(l)]) },
  { id: 'office', zh: '雷总', en: 'Office', at: [83, 36], art: 'k_boss', about: 'The top floor. One contract, eight questions.', acts: () => [['合同', 'Close the contract', 'Hard', hero.flags.deal ? `Best deal: ¥${hero.flags.deal.toLocaleString()}.` : 'Business Chinese, and he’s in a mood.', contract]] },
  { id: 'mountain', zh: '峨眉山', en: 'Mountain', at: [16, 17], art: 'c_chase', about: 'Fog, stairs and thieves.', acts: () => [['追猴子', 'Chase the monkey', 'Medium', 'Long directions, by ear, at a run.', chase],
    ['白师父', 'The old master', 'Hard', hero.flags.monkey ? `By ear only. ${hero.moves.length} of ${MOVES.length} secret techniques learned.` : 'Catch the monkey first.', master, !hero.flags.monkey]] },
]

export function town() {
  screen('map'); music('town')
  $('#pins').replaceChildren(...PLACES.map(p => h('button', { class: 'pin', style: `left:${p.at[0]}%;top:${p.at[1]}%`, onclick: () => visit(p) }, zh(p.zh), h('small', {}, p.en))))
  me()
}
const bar = k => { const v = stat(k); return h('div', { class: 'stat', title: `${STAT[k][1]}: ${STAT[k][2]}` }, h('span', {}, zh(STAT[k][0]), ` ${STAT[k][1]}`), h('i', {}, h('b', { style: `width:${v}%` })), h('em', {}, v < 10 ? v.toFixed(1) : Math.round(v))) }
function me() {
  const due = dueCount(), fresh = newLeft(), rusty = idle() > 1 && hero.last
  show(h('div', { class: 'hero' },
    h('div', {}, h('h2', {}, zh('安守仁'), ` Level ${level()}`), h('p', {}, `¥${hero.money}`, hero.streak > 0 && ` · ${hero.streak}-day streak`, hero.food && ` · full of ${hero.food.name}`),
      h('p', { class: 'due' }, h('b', {}, due), due === 1 ? ' word due, ' : ' words due, ', h('b', {}, fresh), ' new today'),
      h('p', { class: 'dim' }, rusty ? `${idle() - 1} ${idle() === 2 ? 'day' : 'days'} without training, so he’s rusty. ${WAKE - Math.min(hero.clean, WAKE)} clean words and he’s back.` : hero.clean >= GOAL ? 'Done for today. Anything more is extra.' : `${hero.clean} of ${GOAL} clean words toward today’s goal. Only words that are due make him stronger.`)),
    h('div', { class: 'stats' }, ...STATS.map(bar))),
  next(due + fresh ? 'Go train' : 'Go fight', () => visit(PLACES.find(p => p.id === (due + fresh ? 'gym' : 'garage')))))
}
function visit(p) {
  sfx.tick(); document.querySelectorAll('.pin').forEach((b, i) => b.classList.toggle('on', PLACES[i] === p))
  show(h('div', { class: 'row head' }, h('h2', {}, zh(p.zh), ` ${p.en}`), h('p', { class: 'dim' }, p.about)),
    h('div', { class: 'picks' }, ...p.acts().map(([z, name, how, text, go, locked]) => h('button', { class: 'pick act', ...(locked ? { disabled: '' } : {}), onclick: go }, h('b', {}, `${z}  ${name}`, h('small', { class: 'how ' + how }, how)), h('span', {}, text)))),
    h('div', { class: 'row' }, h('button', { class: 'alt', onclick: town }, 'Back')))
}
