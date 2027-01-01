import { useState } from 'react'
import { TRACKS, TRACK_BY_ID, lessonsFor, unitsFor } from '../data/index'
import { FOCUS_MODES } from '../lib/exercises'
import { TipBody } from './Lesson'
import Modal from './Modal'
import { KINDS, stepsFor, stepsOpen } from '../lib/stations'

// Where a track currently stands: the first unfinished lesson and its HSK level.
export function trackStatus(state, trackId) {
  const ls = lessonsFor(trackId)
  const done = ls.filter(l => state.completed[l.id]).length
  const next = ls.find(l => !state.completed[l.id])
  return { done, total: ls.length, next, level: next ? next.unit.level : null, unitTitle: next?.unit.title }
}

const WIGGLE = [0, 56, 84, 56, 0, -56, -84, -56] // px offsets for the winding path

export default function Home({ state, setTrack, setMode, isUnlocked, dueCount, seenCount, onStart, onStep, onPractice, onTestOut, onPlacement, onPlace }) {
  const track = TRACK_BY_ID[state.track] || TRACKS[0]
  const lessons = lessonsFor(track.id)
  const units = unitsFor(track.id)
  const st = trackStatus(state, track.id)
  const [guide, setGuide] = useState(null)
  let pathIdx = 0
  const placed = state.placement?.[track.id]
  const placedCount = TRACKS.filter(t => state.placement?.[t.id]).length

  return (
    <div className="home" style={{ '--accent': track.color }}>
      <div className="track-tabs">
        {TRACKS.map(t => {
          const s = trackStatus(state, t.id)
          return (
            <button key={t.id} className={`track-tab ${t.id === track.id ? 'active' : ''}`} style={{ '--accent': t.color }} onClick={() => setTrack(t.id)}>
              <span className="track-glyph">{t.zh}</span>
              <span className="track-tab-text">
                <b>{t.title}</b>
                <small>{s.level ? `HSK ${s.level}` : 'Complete'} · {Math.round((s.done / s.total) * 100)}%</small>
              </span>
            </button>
          )
        })}
      </div>

      {placedCount === 0 && (
        <button className="placement-banner" onClick={onPlacement}>
          <span className="pb-icon">测</span>
          <span><b>Find your level in each track</b><small>A 5-minute adaptive test per topic, so lessons match where you really are.</small></span>
          <span className="pb-go">Take placement →</span>
        </button>
      )}

      <section className="hero" key={track.id}>
        <div className="hero-glyph">{track.zh}</div>
        <div className="hero-text">
          <div className="eyebrow light">Track · {st.level ? `HSK ${st.level}` : 'Complete'}{placed ? ` · placed ${placed.label} (${placed.score})` : ''}</div>
          <h1>{track.title}</h1>
          <p>{track.blurb}</p>
          <div className="hero-progress"><i style={{ width: `${(st.done / st.total) * 100}%` }} /></div>
          <small>{st.done} of {st.total} lessons{st.unitTitle ? ` · up next: ${st.unitTitle}` : ''}</small>
        </div>
        <div className="hero-actions">
          {placedCount > 0 && !placed && <button className="btn glass" onClick={() => onPlace(track.id)}>Placement test</button>}
          {st.next && <button className="btn white" onClick={() => onStart(st.next)}>{st.done ? 'Continue' : 'Start'} →</button>}
          <button className="btn glass" disabled={!seenCount} onClick={onPractice} title={dueCount ? `${dueCount} due` : ''}>
            ◎ Smart review{dueCount ? <span className="pill">{dueCount}</span> : null}
          </button>
        </div>
      </section>

      <section className="focus">
        <span className="eyebrow">Focus</span>
        <div className="chips">
          {FOCUS_MODES.map(m => (
            <button key={m.id} className={`chip ${state.mode === m.id ? 'active' : ''}`} onClick={() => setMode(m.id)} title={m.desc}>
              <span className="chip-icon">{m.icon}</span>{m.label}
            </button>
          ))}
        </div>
        <span className="muted small focus-desc">{FOCUS_MODES.find(m => m.id === state.mode)?.desc}</span>
      </section>

      {units.map((u, ui) => {
        const uls = lessons.filter(l => l.unit.id === u.id)
        const done = uls.filter(l => state.completed[l.id]).length
        const locked = !isUnlocked(uls[0].id)
        const firstOfLevel = ui === 0 || units[ui - 1].level !== u.level
        const steps = stepsFor(u), stepsUp = stepsOpen(state, u), stepsDone = steps.filter(x => state.stations?.[x.id]).length
        return (
          <div key={u.id}>
            {firstOfLevel && <div className="level-divider"><span>HSK {u.level}</span></div>}
            <section className={`unit ${locked ? 'locked' : ''}`}>
              <div className="unit-banner">
                <div>
                  <div className="eyebrow light">Unit {ui + 1} · HSK {u.level}</div>
                  <h2>{u.title}</h2>
                  <div className="unit-words">{u.words.slice(0, 6).map(w => w[0]).join(' · ')} …</div>
                </div>
                <div className="unit-actions">
                  {u.tip && <button className="btn glass small" onClick={() => setGuide(u)}>📖 Guide</button>}
                  {locked && <button className="btn white small" onClick={() => onTestOut(u)}>Test out ⤴</button>}
                  <span className="unit-count" title={`${done} of ${uls.length} lessons, ${stepsDone} of ${steps.length} extra steps`}>{done}/{uls.length}{stepsDone > 0 && ` +${stepsDone}`}</span>
                </div>
              </div>
              <div className="path">
                {uls.flatMap(l => (l.kind === 'review' ? [...steps, l] : [l])).map(l => {
                  if (l.kind !== 'learn' && l.kind !== 'review') {
                    // The unit's other steps: a story, texting, a scene, characters, the game. Optional, open after Learn II.
                    const got = state.stations?.[l.id], off = WIGGLE[pathIdx++ % WIGGLE.length], k = KINDS[l.kind]
                    return (
                      <div key={l.id} className="path-row" style={{ transform: `translateX(${off}px)` }}>
                        <button className={`node step ${got ? 'complete' : stepsUp ? 'open' : 'locked'}`} disabled={!stepsUp} onClick={() => onStep(l, u)} title={`${k.label}: ${l.title}`}>
                          <span className="node-dot">{stepsUp ? k.zh : '🔒'}</span>
                          <span className="node-cap">{got ? '✓ ' : ''}{k.label}</span>
                        </button>
                        <div className="node-label">
                          <b>{k.label} · {l.title}</b>
                          <small>{stepsUp ? l.sub : 'Opens after Learn II'}</small>
                        </div>
                      </div>
                    )
                  }
                  const c = state.completed[l.id]
                  const open = isUnlocked(l.id)
                  const current = open && !c
                  const off = WIGGLE[pathIdx++ % WIGGLE.length]
                  return (
                    <div key={l.id} className="path-row" style={{ transform: `translateX(${off}px)` }}>
                      <button className={`node ${c ? 'complete' : open ? 'open' : 'locked'} ${l.kind} ${current ? 'current' : ''}`}
                        disabled={!open} onClick={() => onStart(l)} title={l.title}>
                        {current && <span className="start-bubble">START</span>}
                        <span className="node-dot">{c ? '✓' : l.kind === 'review' ? '★' : open ? '▶' : '🔒'}</span>
                      </button>
                      <div className="node-label">
                        <b>{l.title}</b>
                        <small>{l.kind === 'review' ? 'All words + sentences' : l.words.map(w => w.h).join(' ')}</small>
                        {c && (
                          <span className="mode-badges">
                            {c.testedOut && <i className="on tested" title="Tested out">⤴</i>}
                            {FOCUS_MODES.map(m => (
                              <i key={m.id} className={c.modes?.[m.id] ? 'on' : ''} title={`${m.label}${c.modes?.[m.id] ? ' ✓' : ''}`}>{m.icon}</i>
                            ))}
                          </span>
                        )}
                      </div>
                    </div>
                  )
                })}
              </div>
            </section>
          </div>
        )
      })}

      {guide && (
        <Modal onClose={() => setGuide(null)} accent={track.color}>
          <div className="eyebrow">Guide · {guide.title}</div>
          <TipBody tip={guide.tip} />
          <h4 className="modal-sub">Words in this unit</h4>
          <div className="guide-words">
            {guide.words.map(([h, p, e]) => <div key={h}><b>{h}</b><span>{p}</span><small>{e}</small></div>)}
          </div>
        </Modal>
      )}
    </div>
  )
}
