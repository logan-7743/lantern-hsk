import { useEffect, useState } from 'react'
import { speak } from '../lib/speech'
import { hosted, askSignOut } from '../lib/sync'
import '../mobile.css'

// Phone/tablet chrome. The desktop sidebar and right rail are hidden by CSS below their breakpoints;
// these take their place: a sticky stats header (≤1180px) and a bottom tab bar with a "More" sheet (≤760px).

export const PRIMARY_TABS = ['home', 'review', 'watch', 'words']
const SHORT = { watch: 'Watch' }

export function MobileHeader({ studied, streak, xp, todayXp, goal, goalPct, onLog }) {
  return (
    <header className="m-head">
      <span className="seal m-seal" aria-hidden="true">灯</span>
      <div className="m-stats">
        <span className={`m-stat ${studied.total ? 'lit' : ''}`} title={`${studied.total} days studied · ${studied.thisMonth} this month`}>
          <i aria-hidden="true">📅</i><b>{studied.total}</b><small>days</small>
        </span>
        <span className={`m-stat flame-stat ${streak ? 'lit' : ''}`} title={`Day streak · best ${studied.best}`}>
          <i aria-hidden="true">🔥</i><b>{streak}</b><small>streak</small>
        </span>
        <span className="m-stat" title="Total XP"><i aria-hidden="true">✦</i><b>{xp}</b><small>XP</small></span>
      </div>
      <div className="m-goal" title={`Daily goal: ${todayXp} / ${goal} XP`} aria-label={`Daily goal ${todayXp} of ${goal} XP`}>
        <svg viewBox="0 0 44 44" className="ring m-ring">
          <circle cx="22" cy="22" r="18" className="ring-bg" />
          <circle cx="22" cy="22" r="18" className="ring-fg" style={{ strokeDasharray: `${goalPct * 113} 113` }} />
        </svg>
        <span className="m-goal-text"><b>{todayXp}</b><small>/{goal}</small></span>
      </div>
      <button className="m-log" onClick={onLog} title="Log study done outside the app" aria-label="Log study">＋</button>
    </header>
  )
}

export function MobileTabBar({ nav, view, setView, onLog, onNote, wotd }) {
  const [open, setOpen] = useState(false)
  const byId = Object.fromEntries(nav.map(n => [n[0], n]))
  const more = nav.filter(n => !PRIMARY_TABS.includes(n[0]))
  const inMore = !PRIMARY_TABS.includes(view)
  useEffect(() => {
    if (!open) return
    const h = e => e.key === 'Escape' && setOpen(false)
    window.addEventListener('keydown', h)
    return () => window.removeEventListener('keydown', h)
  }, [open])
  const go = id => { setOpen(false); setView(id); window.scrollTo(0, 0) }

  return (
    <>
      <nav className="m-tabs" aria-label="Main">
        {PRIMARY_TABS.map(id => {
          const [, zh, label] = byId[id]
          return (
            <button key={id} className={!open && view === id ? 'active' : ''} onClick={() => go(id)} aria-current={view === id ? 'page' : undefined}>
              <span className="nav-zh">{zh}</span><span className="m-tab-label">{SHORT[id] || label}</span>
            </button>
          )
        })}
        <button className={open || inMore ? 'active' : ''} onClick={() => setOpen(o => !o)} aria-expanded={open} aria-haspopup="dialog">
          <span className="nav-zh">{inMore && !open ? byId[view]?.[1] : '多'}</span>
          <span className="m-tab-label">{inMore && !open ? byId[view]?.[2] : 'More'}</span>
        </button>
      </nav>
      {open && (
        <div className="m-sheet-backdrop" onClick={() => setOpen(false)}>
          <div className="m-sheet" role="dialog" aria-label="More" onClick={e => e.stopPropagation()}>
            <div className="fb-grab m-grab" />
            <div className="m-sheet-actions">
              <button className="btn primary" onClick={() => { setOpen(false); onLog() }}>＋ Log study</button>
              <button className="btn soft" onClick={() => { setOpen(false); onNote() }}>✎ Leave a note</button>
            </div>
            <div className="m-sheet-grid">
              {more.map(([id, zh, label]) => (
                <button key={id} className={view === id ? 'active' : ''} onClick={() => go(id)}>
                  <span className="nav-zh">{zh}</span><span>{label}</span>
                </button>
              ))}
            </div>
            {hosted() && <button className="btn soft m-signout" onClick={askSignOut}><span className="nav-zh">出</span> Sign out</button>}
            {wotd && (
              <button className="m-wotd" onClick={() => speak(wotd.h)}>
                <span className="eyebrow">Word of the day</span>
                <span className="m-wotd-row"><span className="wotd-zh">{wotd.h}</span><span className="wotd-py">{wotd.p}</span></span>
                <span className="muted small">{wotd.e}</span>
              </button>
            )}
          </div>
        </div>
      )}
    </>
  )
}
