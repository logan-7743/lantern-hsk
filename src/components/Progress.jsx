import { TRACKS, STORIES, UNIQUE_WORDS } from '../data/index'
import { FOCUS_MODES } from '../lib/exercises'
import { addDays, today, liveStreak, studyStats } from '../lib/store'
import { trackStatus } from './Home'

export default function Progress({ state, onPickTrack }) {
  const st = studyStats(state)
  const days = Array.from({ length: 14 }, (_, k) => addDays(today(), k - 13))
  const max = Math.max(state.goal, ...days.map(d => state.dailyXp[d] || 0))
  const learned = Object.keys(state.words).length
  const strong = Object.values(state.words).filter(w => w.box >= 4).length
  const lessonsDone = Object.keys(state.completed).length
  const storiesDone = Object.keys(state.stories).length
  const modeCounts = FOCUS_MODES.map(m => [m, Object.values(state.completed).filter(c => c.modes?.[m.id]).length])
  const maxMode = Math.max(1, ...modeCounts.map(([, n]) => n))
  const hard = Object.entries(state.words).filter(([, w]) => w.wrong > 0)
    .sort((a, b) => b[1].wrong - a[1].wrong || a[1].box - b[1].box).slice(0, 10)

  return (
    <div className="progress page">
      <div className="page-head"><h1>Progress</h1><p className="muted">Every track levels up on its own.</p></div>
      <div className="kpis">
        <Kpi icon="📅" label="Days studied" value={st.total} sub={`${st.thisMonth} this month`} />
        <Kpi icon="🔥" label="Day streak" value={liveStreak(state)} sub={`best ${st.best}`} />
        <Kpi icon="✦" label="Total XP" value={state.xp} />
        <Kpi icon="字" label="Words learned" value={`${learned}`} sub={`of ${UNIQUE_WORDS.length}`} />
        <Kpi icon="◆" label="Strong words" value={strong} />
        <Kpi icon="▶" label="Lessons" value={lessonsDone} />
        <Kpi icon="📖" label="Stories" value={storiesDone} sub={`of ${STORIES.length}`} />
      </div>

      <StudyCalendar state={state} st={st} />

      <section className="panel">
        <h3>Last 14 days</h3>
        <div className="xp-chart">
          {days.map(d => {
            const v = state.dailyXp[d] || 0
            return (
              <div key={d} className={`xp-col ${d === today() ? 'today' : ''}`} title={`${d}: ${v} XP`}>
                <div className="xp-bar" style={{ height: `${(v / max) * 100}%` }}>{v > 0 && <span>{v}</span>}</div>
                <small>{new Date(d + 'T00:00:00').toLocaleDateString('en', { weekday: 'narrow' })}</small>
              </div>
            )
          })}
          <div className="goal-line" style={{ bottom: `calc(${(state.goal / max) * 100}% * 0.86 + 22px)` }}><span>goal</span></div>
        </div>
      </section>

      <section className="panel">
        <h3>Tracks</h3>
        <p className="muted small">A track moves when you finish its lessons or test out of a unit. Reviews, stories, texting, videos and characters add to your total XP and streak, not to a track.</p>
        <div className="track-progress">
          {TRACKS.map(t => {
            const s = trackStatus(state, t.id)
            return (
              <button key={t.id} className="tp-row" style={{ '--accent': t.color }} onClick={() => onPickTrack(t.id)}>
                <span className="track-glyph">{t.zh}</span>
                <span className="tp-main">
                  <b>{t.title}</b>
                  <span className="tp-bar"><i style={{ width: `${(s.done / s.total) * 100}%` }} /></span>
                </span>
                <span className="tp-level">{s.level ? `HSK ${s.level}` : '✓ Done'}<small>{s.done}/{s.total}</small></span>
              </button>
            )
          })}
        </div>
      </section>

      <div className="two-col">
        <section className="panel">
          <h3>Skills practised</h3>
          <p className="muted small">Lessons completed in each focus mode</p>
          {modeCounts.map(([m, n]) => (
            <div key={m.id} className="skill-row">
              <span className="chip-icon">{m.icon}</span><span>{m.label}</span>
              <span className="skill-bar"><i style={{ width: `${(n / maxMode) * 100}%` }} /></span><b>{n}</b>
            </div>
          ))}
        </section>
        <section className="panel">
          <h3>Trickiest words</h3>
          <p className="muted small">Most missed. These come back in review more often.</p>
          {hard.length ? hard.map(([h, w]) => (
            <div key={h} className="hard-row"><b>{h}</b><span className="muted">✗ {w.wrong} · ✓ {w.right}</span></div>
          )) : <p className="muted">No mistakes yet. 厉害!</p>}
        </section>
      </div>
    </div>
  )
}

function Kpi({ icon, label, value, sub }) {
  return (
    <div className="kpi">
      <span className="kpi-icon">{icon}</span>
      <b>{value}{sub && <small> {sub}</small>}</b>
      <span>{label}</span>
    </div>
  )
}

// Every day you studied, lit up. Darker = more XP that day (relative to your daily goal).
function StudyCalendar({ state, st }) {
  const WEEKS = 26
  const t = today()
  const dow = (new Date(t + 'T00:00:00').getDay() + 6) % 7 // Monday = 0
  const start = addDays(t, -(WEEKS - 1) * 7 - dow)
  const cols = Array.from({ length: WEEKS }, (_, w) => Array.from({ length: 7 }, (_, d) => addDays(start, w * 7 + d)))
  const lvl = xp => (!xp ? 0 : xp < state.goal / 2 ? 1 : xp < state.goal ? 2 : xp < state.goal * 2 ? 3 : 4)
  const monthLabel = col => { const d = col[0]; return +d.slice(8) <= 7 ? new Date(d + 'T00:00:00').toLocaleDateString('en', { month: 'short' }) : '' }
  return (
    <section className="panel study-cal">
      <div className="study-cal-head">
        <h3>Days studied</h3>
        <div className="study-cal-stats">
          <span><b>{st.total}</b> total</span>
          <span><b>{st.thisMonth}</b> of {st.dayOfMonth} days this month</span>
          <span><b>{st.last30}</b> in the last 30 days</span>
          <span><b>{st.best}</b> best streak</span>
        </div>
      </div>
      <div className="cal-wrap">
        <div className="cal-days"><span>Mon</span><span /><span>Wed</span><span /><span>Fri</span><span /><span /></div>
        <div className="cal-grid">
          {cols.map((col, w) => (
            <div key={w} className="cal-col">
              <small className="cal-month">{monthLabel(col)}</small>
              {col.map(d => d > t
                ? <i key={d} className="cal-cell future" />
                : <i key={d} className={`cal-cell l${lvl(state.dailyXp[d])} ${d === t ? 'today' : ''}`} title={`${new Date(d + 'T00:00:00').toLocaleDateString('en', { weekday: 'short', month: 'short', day: 'numeric' })}: ${state.dailyXp[d] || 0} XP`} />)}
            </div>
          ))}
        </div>
      </div>
      <div className="cal-legend muted small">Less <i className="cal-cell l0" /><i className="cal-cell l1" /><i className="cal-cell l2" /><i className="cal-cell l3" /><i className="cal-cell l4" /> More · a day counts as studied with any XP</div>
    </section>
  )
}
