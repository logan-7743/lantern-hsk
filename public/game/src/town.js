// 新海: the map, what each place offers, and how he's doing.
import { LEVELS, linesOf } from './levels/index.js'
import { MOVES, HELLO, DISHES, FOLLOWUPS, DEAL, MONKEY, CHASE } from './story.js'
import { wordsIn, prepare, advice } from './logic.js'
import FILMS from './cinema.js'
import { $, h, zh, show, screen, next, read, save } from './ui.js'
import { sfx, music } from './sound.js'
import { inApp, hero, stat, level, idle, STAT, STATS, GOAL, WAKE, dueCount, newLeft, TRACKS, completed, appTrack, source, setSource } from './hero.js'
import { start, found, total } from './fight.js'
import { bag, run, lift, wrestle, compass, champ, master, champWords, masterWords, FEE } from './gym.js'
import { noodles, contract, chase } from './scenes.js'
import { cinema } from './theater.js'

// What to finish in Lantern first. Worked out from the Chinese an activity really uses: course words found in its lines, counted by track and unit.
// A line's own answer counts whatever its length; inside running text only words of two characters or more do. Nothing is said when too few words point anywhere.
const COURSE = { tracks: TRACKS }, KNOWN = new Set(TRACKS.flatMap(t => t.units.flatMap(u => u.words))), full = l => l.pre + l.word + l.post
const prep = (texts, lines = [], lead) => advice(prepare([...new Set([...wordsIn([...texts, ...lines.map(full)], COURSE), ...lines.map(l => l.word).filter(w => KNOWN.has(w))])], COURSE), completed, lead)
const PREP = { noodles: () => prep([HELLO[0], ...FOLLOWUPS.flatMap(q => [q.ask[0], q.say[0][0]])], DISHES), office: () => prep(DEAL.map(d => d.ask[0]), DEAL), chase: () => prep([MONKEY.start[0], ...CHASE.map(c => c.zh)], MONKEY.trade), fight: l => prep(l.taunts.map(t => t.taunt[0]), linesOf(l)) }
// 铁兰 and 白师父 use the learner's own words, so the five they are about to ask are drawn here and handed over.
const drawn = (ws, go, lead) => [() => go(ws), advice(prepare(ws.map(w => w.word), COURSE), completed, lead)]

// at: where the pin sits on the map, in percent
export const PLACES = [
  { id: 'gym', zh: '拳馆', en: 'Gym', at: [46, 50], art: 'bag_ready', about: 'Where your reviews turn into muscle.', acts: () => [
    ['沙袋', 'Heavy bag', 'Easy', 'Words you know, fast. Speed.', bag], ['跑步', 'Running', 'Easy', 'Words in your earbuds. Stamina.', run], ['举重', 'Lifting', 'Medium', 'Shaky words, three sets. Power.', lift], ['摔跤', 'Wrestling', 'Medium', 'Build sentences. Technique.', wrestle], ['方向', 'Compass pads', 'Medium', `North, southwest, and the rest, by ear. Pays a little.${hero.flags.compass ? ` Best: ${hero.flags.compass} of 15.` : ''}`, compass],
    ['铁兰', 'The champ', 'Hard', `Words you keep forgetting, with tones, while she swings at you. ¥${FEE}.`, ...drawn(champWords(), champ, 'Her words today')]] },
  { id: 'noodles', zh: '面馆', en: 'Noodles', at: [13, 68], art: 'n_shop', about: 'Order in Chinese. You get what you said.', acts: () => [['吃饭', 'Eat', 'Easy', `A meal helps in your next fight. You have ¥${hero.money}.`, noodles, PREP.noodles()]] },
  { id: 'garage', zh: '车库', en: 'Garage', at: [80, 74], art: 'four', about: 'Rex’s people are waiting.', acts: () => LEVELS.map((l, i) => [l.zh, l.name, ['Easy', 'Medium', 'Hard'][i], `${l.pitch} ${found(l).length} of ${total(l)} endings.`, () => start(l), PREP.fight(l)]) },
  { id: 'office', zh: '雷总', en: 'Office', at: [83, 36], art: 'k_boss', about: 'The top floor. One contract, eight questions.', acts: () => [['合同', 'Close the contract', 'Hard', hero.flags.deal ? `Best deal: ¥${hero.flags.deal.toLocaleString()}.` : 'Business Chinese, and he’s in a mood.', contract, PREP.office()]] },
  { id: 'mountain', zh: '峨眉山', en: 'Mountain', at: [16, 17], art: 'c_chase', about: 'Fog, stairs and thieves.', acts: () => [['追猴子', 'Chase the monkey', 'Medium', 'Long directions, by ear, at a run.', chase, PREP.chase()],
    ['白师父', 'The old master', 'Hard', hero.flags.monkey ? `By ear only. ${hero.moves.length} of ${MOVES.length} secret techniques learned.` : 'Catch the monkey first.', ...(hero.flags.monkey ? drawn(masterWords(), master, 'His words today') : [master, '']), !hero.flags.monkey]] },
]
// Not on the 3D street yet, so it is kept out of PLACES, which the street walks through.
const CINEMA = { id: 'cinema', zh: '影院', en: 'Cinema', at: [56, 29], art: 'four', about: 'Sticky floor, short films, and a quiz on the way out.', acts: () => {
  const seen = FILMS.filter(f => f.id in (hero.flags.films || {})).length
  return [['看电影', 'Watch a scene', 'Easy', FILMS.length ? `${FILMS.length} ${FILMS.length === 1 ? 'scene' : 'scenes'} from the series, each with a quiz that pays. ${seen} watched.` : 'Nothing showing yet.', cinema, '']]
} }
const SPOTS = [...PLACES, CINEMA]

// The street on foot is not part of the copy inside Lantern yet.
export const on3d = () => !inApp && read('zp-3d', false)
// On foot if that is how you left it; the flat map otherwise, or if this browser can't draw 3D.
export async function town() {
  if (on3d()) try { return await (await import('./walk.js')).walk() } catch (e) { console.warn('No 3D here:', e); save('zp-3d', false) }
  map()
}
function map() {
  screen('map'); music('town')
  $('#pins').replaceChildren(...SPOTS.map(p => h('button', { class: 'pin', style: `left:${p.at[0]}%;top:${p.at[1]}%`, onclick: () => visit(p) }, zh(p.zh), h('small', {}, p.en))))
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
  next(due + fresh ? 'Go train' : 'Go fight', () => visit(PLACES.find(p => p.id === (due + fresh ? 'gym' : 'garage'))), !inApp && h('button', { class: 'alt', onclick: () => { save('zp-3d', true); town() } }, 'Walk around in 3D')))
}
export function visit(p) {
  sfx.tick(); document.querySelectorAll('.pin').forEach((b, i) => b.classList.toggle('on', SPOTS[i] === p))
  show(h('div', { class: 'row head' }, h('h2', {}, zh(p.zh), ` ${p.en}`), h('p', { class: 'dim' }, p.about)), p.id === 'gym' && from(),
    h('div', { class: 'picks' }, ...p.acts().map(([z, name, how, text, go, why, locked]) => h('button', { class: 'pick act', ...(locked ? { disabled: '' } : {}), onclick: () => go() }, h('b', {}, `${z}  ${name}`, h('small', { class: 'how ' + how }, how)), h('span', {}, text), why && h('span', { class: 'prep' }, why)))),
    h('div', { class: 'row' }, h('button', { class: 'alt', onclick: town }, 'Back')))
}
// The gym's four workouts draw from one track, or from everything.
function from() {
  const now = source()?.id || 'all', o = (id, text) => h('option', { value: id, ...(id === now ? { selected: '' } : {}) }, text)
  return h('label', { class: 'from' }, 'Words from: ', h('select', { onchange: e => setSource(e.target.value) }, ...TRACKS.map(t => o(t.id, t.title + (t.id === appTrack ? ' (your track)' : ''))), o('all', 'Everything')))
}
