import { useMemo, useState } from 'react'
import { TRACKS, ALL_WORDS, WORD_BY_ID } from '../data/index'
import { metrics, priority, ago, fmtMs, FLAG_INFO, SKILL_NAMES, analyticsReport } from '../lib/analytics'
import Mistakes from './Mistakes'
import { speak } from '../lib/speech'

const SORTS = [
  ['priority', 'Needs work'], ['mastery', 'Mastery'], ['last', 'Last seen'], ['err', 'Error rate'], ['speed', 'Slowest'],
]
const FILTERS = [['all', 'All'], ['struggling', 'Struggling'], ['slow', 'Slow'], ['fading', 'Fading'], ['strong', 'Strong']]

export default function Insights({ state, onSmart }) {
  const [track, setTrack] = useState('all')
  const [filter, setFilter] = useState('all')
  const [sort, setSort] = useState('priority')
  const [copied, setCopied] = useState(false)
  const now = Date.now()

  const rows = useMemo(() => {
    const ids = new Set(ALL_WORDS.filter(w => track === 'all' || w.track === track).map(w => w.h))
    return Object.entries(state.words)
      .filter(([h]) => ids.has(h) && WORD_BY_ID[h])
      .map(([h, s]) => ({ w: WORD_BY_ID[h], s, m: metrics(s, now) }))
  }, [state.words, track])

  const shown = rows
    .filter(r => filter === 'all' || r.m.flags.includes(filter))
    .sort((a, b) => ({
      priority: priority(b.m) - priority(a.m),
      mastery: b.m.mastery - a.m.mastery,
      last: (a.m.daysSince ?? 1e9) - (b.m.daysSince ?? 1e9),
      err: b.m.errRate - a.m.errRate,
      speed: (b.m.medianMs ?? -1) - (a.m.medianMs ?? -1),
    })[sort])

  const count = f => rows.filter(r => r.m.flags.includes(f)).length
  const avgMastery = rows.length ? Math.round(rows.reduce((a, r) => a + r.m.mastery, 0) / rows.length) : 0
  const allTimes = rows.map(r => r.m.medianMs).filter(x => x != null).sort((a, b) => a - b)
  const medianSpeed = allTimes.length ? allTimes[Math.floor(allTimes.length / 2)] : null
  const skills = {}
  for (const r of rows) for (const [k, s] of Object.entries(r.s.skills || {})) { skills[k] ||= { r: 0, w: 0 }; skills[k].r += s.r; skills[k].w += s.w }
  const buckets = [0, 0, 0, 0, 0]
  rows.forEach(r => buckets[Math.min(4, Math.floor(r.m.mastery / 20))]++)
  const maxBucket = Math.max(1, ...buckets)
  const sessions = (state.sessions || []).slice(-8).reverse()

  function copy() {
    navigator.clipboard.writeText(analyticsReport(state, WORD_BY_ID)).then(() => { setCopied(true); setTimeout(() => setCopied(false), 2000) })
  }
  const smartFrom = list => onSmart(list.map(r => r.w), filter === 'all' ? 'Smart session' : `Smart session · ${FLAG_INFO[filter].label}`)

  return (
    <div className="insights page">
      <div className="page-head">
        <h1>Insights</h1>
        <p className="muted">What you get wrong anywhere in the app, and how well you know each word. Smart sessions build lessons around your weak spots.</p>
      </div>

      <Mistakes answers={state.answers} onPractise={words => onSmart(words, 'Words you got wrong')} />

      <h2 className="ins-h">Word by word</h2>
      <div className="filters">
        <div className="chips">
          <button className={`chip ${track === 'all' ? 'active' : ''}`} onClick={() => setTrack('all')}>All tracks</button>
          {TRACKS.map(t => (
            <button key={t.id} className={`chip ${track === t.id ? 'active' : ''}`} onClick={() => setTrack(t.id)}>
              <span className="chip-icon">{t.zh}</span>{t.title}
            </button>
          ))}
        </div>
      </div>

      {!rows.length ? (
        <div className="panel empty">
          <h3>No data yet</h3>
          <p className="muted">Do a lesson or two and your word analytics will show up here.</p>
        </div>
      ) : (
        <>
          <div className="kpis">
            <Kpi icon="字" label="Words practised" value={rows.length} />
            <Kpi icon="◆" label="Avg mastery" value={avgMastery} />
            <Kpi icon="⏱" label="Median recognition" value={fmtMs(medianSpeed)} />
            <Kpi icon="✕" label="Struggling" value={count('struggling')} tone="red" onClick={() => setFilter('struggling')} />
            <Kpi icon="⏱" label="Slow recall" value={count('slow')} tone="gold" onClick={() => setFilter('slow')} />
            <Kpi icon="◐" label="Fading" value={count('fading')} tone="blue" onClick={() => setFilter('fading')} />
          </div>

          <div className="two-col">
            <section className="panel">
              <h3>Skill accuracy</h3>
              {Object.entries(SKILL_NAMES).map(([k, name]) => {
                const s = skills[k]
                const p = s ? s.r / (s.r + s.w) : 0
                return (
                  <div key={k} className="skill-row wide">
                    <span className="level-chip">{name}</span>
                    <span className="skill-bar"><i className={p >= 0.85 ? 'solid' : ''} style={{ width: `${p * 100}%` }} /></span>
                    <b>{s ? `${Math.round(p * 100)}%` : '—'}</b>
                  </div>
                )
              })}
            </section>
            <section className="panel">
              <h3>Mastery spread</h3>
              <div className="hist">
                {buckets.map((b, k) => (
                  <div key={k} className="hist-col">
                    <div className="hist-bar" style={{ height: `${(b / maxBucket) * 100}%`, '--h': `${k * 30}` }}><span>{b || ''}</span></div>
                    <small>{k * 20}–{k * 20 + 19 + (k === 4 ? 1 : 0)}</small>
                  </div>
                ))}
              </div>
            </section>
          </div>

          <section className="panel">
            <div className="table-head">
              <div className="chips">
                {FILTERS.map(([id, label]) => (
                  <button key={id} className={`chip small ${filter === id ? 'active' : ''}`} onClick={() => setFilter(id)}>{label}</button>
                ))}
              </div>
              <div className="seg">
                {SORTS.map(([id, label]) => <button key={id} className={sort === id ? 'active' : ''} onClick={() => setSort(id)}>{label}</button>)}
              </div>
            </div>
            <div className="table-actions">
              <span className="muted small">{shown.length} words</span>
              <button className="btn soft small" onClick={copy}>{copied ? '✓ Copied' : '📋 Copy analytics'}</button>
              <button className="btn primary small" disabled={!shown.length} onClick={() => smartFrom(shown)}>◎ Smart session on these</button>
            </div>
            <div className="wtable">
              <div className="wrow whead">
                <span>Word</span><span>Mastery</span><span>Accuracy</span><span>Recognition</span><span>Last seen</span><span>Weakest</span>
              </div>
              {shown.slice(0, 150).map(({ w, s, m }) => (
                <div key={w.h} className="wrow" onClick={() => speak(w.h)}>
                  <span className="wcell-word"><b>{w.h}</b><small>{w.p} · {w.e}</small>
                    <span className="flag-chips">{m.flags.map(f => <i key={f} className={`flag ${f}`} title={FLAG_INFO[f].desc}>{FLAG_INFO[f].icon} {FLAG_INFO[f].label}</i>)}</span>
                  </span>
                  <span><span className="mastery"><i style={{ width: `${m.mastery}%`, background: `hsl(${m.mastery * 1.3}, 65%, 48%)` }} /></span><small>{m.mastery}</small></span>
                  <span>{Math.round((1 - m.errRate) * 100)}%<small> of {m.attempts}</small></span>
                  <span>{fmtMs(m.medianMs)}</span>
                  <span>{ago(m.daysSince)}</span>
                  <span className="muted small">{m.weakSkill && m.weakAcc < 0.85 ? `${SKILL_NAMES[m.weakSkill]} ${Math.round(m.weakAcc * 100)}%` : '—'}</span>
                </div>
              ))}
            </div>
          </section>

          {sessions.length > 0 && (
            <section className="panel">
              <h3>Recent sessions</h3>
              {sessions.map((s, k) => (
                <div key={k} className="hard-row">
                  <span>{s.kind}{s.track ? ` · ${TRACKS.find(t => t.id === s.track)?.title ?? s.track}` : ''}{s.mode ? ` · ${s.mode}` : ''}</span>
                  <span className="muted">{[s.label, s.acc != null && `${Math.round(s.acc * 100)}%`, s.n ? `${s.n} q` : null, s.dur ? `${Math.max(1, Math.round(s.dur / 60000))} min` : null, s.xp ? `+${s.xp} XP` : null, ago((Date.now() - s.t) / 864e5)].filter(Boolean).join(' · ')}</span>
                </div>
              ))}
            </section>
          )}
        </>
      )}
    </div>
  )
}

function Kpi({ icon, label, value, tone, onClick }) {
  return (
    <button className={`kpi ${tone || ''}`} onClick={onClick} disabled={!onClick}>
      <span className="kpi-icon">{icon}</span>
      <b>{value}</b>
      <span>{label}</span>
    </button>
  )
}
