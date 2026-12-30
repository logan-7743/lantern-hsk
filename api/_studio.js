// What the hosted dashboard may hold: numbers, post titles and the schedule. Everything is picked by name, so notes, diary
// text, file paths or anything added to data.json later stays on the owner's computer unless it is listed here.
// Used twice: before the upload (scripts/studio-push.mjs) and again on the server (api/studio.js).
const num = v => (typeof v === 'number' && Number.isFinite(v) ? v : null)
const str = (v, n = 200) => (typeof v === 'string' ? v.slice(0, n) : null)
const list = (v, f, n = 500) => (Array.isArray(v) ? v.slice(-n).map(f) : [])
const each = (o, f) => Object.fromEntries(Object.entries(o && typeof o === 'object' ? o : {}).slice(0, 40).map(([k, v]) => [str(k, 40), f(v)]))
const COUNTS = ['views', 'likes', 'comments', 'shares', 'saves']
const counts = o => Object.fromEntries(COUNTS.flatMap(m => [[m, num(o?.[m])], [m + '_change', num(o?.[m + '_change'])]]))
const point = p => ({ day: str(p?.day, 10), value: num(p?.value) })
const taps = o => ({ totals: each(o?.totals, num), by_day: list(o?.by_day, d => ({ ...each(d, num), day: str(d?.day, 10) }), 100) })

const panels = {
  github: p => ({
    totals: each(p?.totals, num), changes: { ...each(p?.changes, num), since: str(p?.changes?.since, 30) }, recent_items: [],
    repos: list(p?.repos, r => ({ name: str(r?.name), url: /^https:\/\/github\.com\//.test(r?.url) ? str(r.url) : '', description: str(r?.description, 300), topics: list(r?.topics, t => str(t, 50)), license: str(r?.license, 40), pushed_at: str(r?.pushed_at, 30), stars: num(r?.stars), stars_today: num(r?.stars_today), forks: num(r?.forks), open_issues: num(r?.open_issues) }), 100),
  }),
  links: p => ({ days: num(p?.days), ...taps(p), ...(p?.owner ? { owner: taps(p.owner) } : {}) }),
}

export function slim(d) {
  if (!d || typeof d !== 'object' || !d.metrics || !Array.isArray(d.schedule)) return null
  const m = d.metrics
  return {
    built_at: str(d.built_at, 30), today: str(d.today, 10), platform_names: each(d.platform_names, v => str(v, 40)), platform_order: list(d.platform_order, p => str(p, 40)),
    metrics: {
      breakdown: each(m.breakdown, b => ({ ...counts(b), posts: num(b?.posts), latest_day: str(b?.latest_day, 10), prev_day: str(b?.prev_day, 10) })),
      followers: each(m.followers, f => ({ latest: num(f?.latest), change: num(f?.change), series: list(f?.series, point) })),
      posts: list(m.posts, p => ({ id: str(p?.id, 80), platform: str(p?.platform, 40), title: str(p?.title), published: str(p?.published, 30), ...counts(p), avg_watch_s: num(p?.avg_watch_s), completion_pct: num(p?.completion_pct), checked_raw: str(p?.checked, 30), ids_seen: [], extras: {}, history: list(p?.history, h => ({ at: str(h?.at, 30), views: num(h?.views), likes: num(h?.likes), comments: num(h?.comments) }), 200) })),
    },
    schedule: list(d.schedule.filter(s => s?.when), s => ({ when: str(s.when, 30), has_time: s.has_time === true, precision: str(s.precision, 10), platform: str(s.platform, 40), status: str(s.status, 20), title: str(s.title), ...(Array.isArray(s.conflict) ? { conflict: list(s.conflict, t => str(t)) } : {}), ...(s.metrics ? { metrics: counts(s.metrics) } : {}) })),
    importers: list(d.importers, i => i).filter(i => i?.state === 'ok' && Object.hasOwn(panels, i.name)).map(i => ({ name: i.name, platform: str(i.platform, 40), state: 'ok', panel: panels[i.name](i.panel) })),
    events: [], projects: [], diary: [],
  }
}
