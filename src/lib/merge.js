import { mergeAnswers } from './answers.js'
import { mergeHomework } from './homework.js'

// Merging progress between devices (phone, laptop). Shared by the browser and the /api/state function.
//
// mergeState(server, local, base):
//   server: what the cloud holds now
//   local:  this device's state
//   base:   the server state this device last synced with ({ xp, dailyXp }), or null on a device's first sync
//
// XP is additive: the server gets this device's *gain* since it last synced, so studying on two devices
// on the same day adds up instead of one overwriting the other. Everything else merges per item, newest wins.

const byLast = (a, b) => ((b?.last ?? 0) > (a?.last ?? 0) || ((b?.last ?? 0) === (a?.last ?? 0) && (b?.reps ?? 0) > (a?.reps ?? 0)) ? b : a)
const bestOf = (a, b) => (!a ? b : !b ? a : {
  ...a, ...b,
  best: Math.max(a.best ?? 0, b.best ?? 0), times: Math.max(a.times ?? 0, b.times ?? 0),
  ...(a.modes || b.modes ? { modes: { ...a.modes, ...b.modes } } : {}),
  testedOut: a.testedOut && b.testedOut ? true : undefined, // a real pass on either device beats a test-out
})
const newerDate = (a, b) => (!a ? b : !b ? a : String(b.date ?? b.at ?? '') > String(a.date ?? a.at ?? '') ? b : a)
const newerU = (a, b) => (!a ? b : !b ? a : (b.u ?? b.t ?? 0) >= (a.u ?? a.t ?? 0) ? b : a)

function mergeMap(a = {}, b = {}, pick) {
  const out = { ...a }
  for (const [k, v] of Object.entries(b)) out[k] = k in out ? pick(out[k], v) : v
  return out
}
function mergeList(a = [], b = [], id, pick) {
  const m = new Map()
  for (const x of a) m.set(id(x), x)
  for (const x of b) { const k = id(x); m.set(k, m.has(k) ? pick(m.get(k), x) : x) }
  return [...m.values()]
}

const addDay = (day, n) => { const d = new Date(day + 'T00:00:00Z'); d.setUTCDate(d.getUTCDate() + n); return d.toISOString().slice(0, 10) }
// Streak = consecutive days with XP ending on the most recent study day.
function streakFrom(dailyXp) {
  const days = Object.keys(dailyXp).filter(d => dailyXp[d] > 0).sort()
  const last = days[days.length - 1]
  if (!last) return { streak: 0, lastDay: null }
  const set = new Set(days)
  let n = 0, d = last
  while (set.has(d)) { n++; d = addDay(d, -1) }
  return { streak: n, lastDay: last }
}

export function mergeState(server, local, base) {
  if (!server) return local
  if (!local) return server
  const first = !base
  const b = base || { xp: 0, dailyXp: {} }

  const dailyXp = { ...server.dailyXp }
  const days = new Set([...Object.keys(local.dailyXp || {}), ...Object.keys(b.dailyXp || {})])
  for (const d of days) {
    const gain = (local.dailyXp?.[d] ?? 0) - (b.dailyXp?.[d] ?? 0)
    if (gain) dailyXp[d] = Math.max(0, (dailyXp[d] ?? 0) + gain)
  }
  const xp = Math.max(0, (server.xp ?? 0) + ((local.xp ?? 0) - (b.xp ?? 0)))

  const deletedDecks = [...new Set([...(server.deletedDecks || []), ...(local.deletedDecks || [])])]
  const decks = mergeList(server.decks, local.decks, d => d.id, newerU).filter(d => !deletedDecks.includes(d.id))
  const cards = Object.fromEntries(Object.entries(mergeMap(server.cards, local.cards, byLast)).filter(([k]) => !deletedDecks.includes(k.split(':')[0])))

  const sessions = mergeList(server.sessions, local.sessions, e => e.key || `${e.t}:${e.kind}`, (x, y) => ((y.xp ?? 0) >= (x.xp ?? 0) ? y : x))
    .sort((x, y) => x.t - y.t).slice(-300)

  // Preferences (theme, goal, current track…) follow the device, except on a fresh device, which adopts the cloud's.
  const prefs = first ? server : local
  return {
    ...server, ...local,
    goal: prefs.goal, track: prefs.track, mode: prefs.mode, showPinyin: prefs.showPinyin,
    settings: { ...(first ? local.settings : server.settings), ...prefs.settings },
    xp, dailyXp, ...streakFrom(dailyXp),
    words: mergeMap(server.words, local.words, byLast),
    cards, decks, deletedDecks, sessions,
    completed: mergeMap(server.completed, local.completed, bestOf),
    stories: mergeMap(server.stories, local.stories, bestOf),
    theater: mergeMap(server.theater, local.theater, bestOf),
    stations: mergeMap(server.stations, local.stations, bestOf),
    maps: mergeMap(server.maps, local.maps, (a, b) => ({ ...a, ...b, n: Math.max(a.n || 0, b.n || 0), times: Math.max(a.times || 0, b.times || 0) })),
    radicals: mergeMap(server.radicals, local.radicals, byLast),
    writing: mergeMap(server.writing, local.writing, byLast),
    homework: mergeHomework(server.homework, local.homework),
    placement: mergeMap(server.placement, local.placement, newerDate),
    // Answers the AI judge accepted, per reference sentence: union.
    accepted: Object.fromEntries([...new Set([...Object.keys(server.accepted || {}), ...Object.keys(local.accepted || {})])]
      .map(k => [k, [...new Set([...(server.accepted?.[k] || []), ...(local.accepted?.[k] || [])])]])),
    answers: mergeAnswers(server.answers, local.answers),
    ratings: mergeMap(server.ratings, local.ratings, (a, b) => ((b?.t ?? 0) >= (a?.t ?? 0) ? b : a)),
    chats: mergeList(server.chats, local.chats, c => c.id, (a, b) => ((b?.t ?? 0) >= (a?.t ?? 0) ? b : a)).sort((x, y) => x.t - y.t).slice(-60),
    feedback: mergeList(server.feedback, local.feedback, f => f.id, newerU).sort((x, y) => y.t - x.t),
  }
}
