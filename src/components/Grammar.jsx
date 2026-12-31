import { useEffect, useRef, useState } from 'react'
import { ALL_WORDS, GRAMMAR, TRACKS, TRACK_BY_ID } from '../data/index'
import { STATUS, lastTry, statusOf, suggest } from '../lib/homework'
import { useBack } from '../lib/nav'
import { speak } from '../lib/speech'
import { ago } from '../lib/analytics'
import Flashcards from './Flashcards'
import Homework from './Homework'
import LevelChips from './LevelChips'
import './grammar.css'

const FILTERS = ['all', ...Object.keys(STATUS)]
const inSearch = (g, s) => [g.title, g.form, g.tip.body, g.unit.title, ...g.examples.flat()].some(t => t.toLowerCase().includes(s))

// Every grammar point in the course. Each one is read, drilled, and then used in three sentences of your own (Homework.jsx).
// point: the id of the open one; App keeps it, so a drill comes back to the point it started from.
export default function Grammar({ state, point, onPoint, onDrill, onAnswer, onReviewed, onHomework, onAward }) {
  const [q, setQ] = useState('')
  const [track, setTrack] = useState('all')
  const [level, setLevel] = useState('all')
  const [status, setStatus] = useState('all')
  const scroll = useRef(0)
  const open = GRAMMAR.find(g => g.id === point)
  useEffect(() => { window.scrollTo(0, open ? 0 : scroll.current) }, [point])
  const homework = state.homework || {}
  if (open) {
    return <Point key={open.id} g={open} state={state} onBack={() => onPoint(null)} onDrill={() => onDrill(open)} onAnswer={onAnswer} onReviewed={onReviewed}
      onHomework={fn => onHomework(open.id, fn)} onAward={onAward} />
  }

  const show = id => { scroll.current = window.scrollY; onPoint(id) }
  const s = q.trim().toLowerCase()
  const found = GRAMMAR.filter(g => (track === 'all' || g.track === track) && (level === 'all' || g.level === level) && (!s || inSearch(g, s)))
  const list = found.filter(g => status === 'all' || statusOf(homework[g.id]) === status)
  const count = id => (id === 'all' ? found.length : found.filter(g => statusOf(homework[g.id]) === id).length)
  const today = suggest(GRAMMAR, homework, { track: state.track, completed: state.completed })

  return (
    <div className="grammar page">
      <div className="page-head">
        <h1>Grammar</h1>
        <p className="muted">Read the pattern, drill it, then write three sentences of your own and get them corrected.</p>
      </div>
      <button className="gr-today" style={{ '--accent': TRACK_BY_ID[today.point.track].color }} onClick={() => show(today.point.id)}>
        <span className="eyebrow">{today.doneToday ? '✓ Today’s homework is done. One more?' : 'Today’s homework'}</span>
        <b>{today.point.title}</b>
        <span className="muted small"><Level g={today.point} /> {today.why}</span>
        <span className="gr-go" aria-hidden="true">→</span>
      </button>

      <input className="text-in search" aria-label="Search grammar" placeholder="Search patterns, e.g. 既然, even, 把…" value={q} onChange={e => setQ(e.target.value)} />
      <div className="filters gr-filters">
        <div className="chips" role="group" aria-label="Track">
          <button className={`chip ${track === 'all' ? 'active' : ''}`} aria-pressed={track === 'all'} onClick={() => setTrack('all')}>All tracks</button>
          {TRACKS.map(t => (
            <button key={t.id} className={`chip ${track === t.id ? 'active' : ''}`} aria-pressed={track === t.id} onClick={() => setTrack(t.id)}>
              <span className="chip-icon">{t.zh}</span>{t.title}
            </button>
          ))}
        </div>
        <LevelChips value={level} onChange={setLevel} />
        <div className="chips" role="group" aria-label="Homework">
          {FILTERS.map(id => (
            <button key={id} className={`chip ${status === id ? 'active' : ''}`} aria-pressed={status === id} onClick={() => setStatus(id)}>{id === 'all' ? 'Any status' : STATUS[id]} · {count(id)}</button>
          ))}
        </div>
      </div>

      {!list.length && <div className="panel empty muted">No grammar points match.</div>}
      <div className="gr-list">
        {list.map(g => (
          <button key={g.id} className="gr-card" style={{ '--accent': TRACK_BY_ID[g.track].color }} onClick={() => show(g.id)}>
            <span className="gr-title">{g.title}</span>
            <span className="gr-meta"><Level g={g} /><small className="muted">{TRACK_BY_ID[g.track].title} · {g.unit.title}</small></span>
            <Status rec={homework[g.id]} />
          </button>
        ))}
      </div>
    </div>
  )
}

const Level = ({ g }) => <span className={`level l${g.level}`}>HSK {g.level}</span>
function Status({ rec }) {
  const s = statusOf(rec), last = lastTry(rec)
  return <span className={`gr-status ${s}`}>{s === 'done' && '✓ '}{s === 'doing' && last && !last.c ? 'Waiting to be checked' : STATUS[s]}</span>
}

// The Chinese with the pieces of the pattern picked out.
function Marked({ zh, g }) {
  const parts = [...new Set(g.mark || g.anchors)].sort((a, b) => b.length - a.length)
  return zh.split(new RegExp(`(${parts.join('|')})`)).map((t, k) => (k % 2 ? <mark key={k}>{t}</mark> : t))
}

function Point({ g, state, onBack, onDrill, onAnswer, onReviewed, onHomework, onAward }) {
  useBack(onBack)
  const [cards, setCards] = useState(false)
  const t = TRACK_BY_ID[g.track], rec = state.homework?.[g.id]
  const words = g.words.map(h => ALL_WORDS.find(w => w.unit === g.unit.id && w.h === h)).filter(Boolean)
  return (
    <div className="grammar page gr-point" style={{ '--accent': t.color }}>
      <button className="link-btn gr-back" onClick={onBack}>← All grammar points</button>
      <div className="page-head">
        <h1>{g.title}</h1>
        <p className="gr-meta"><Level g={g} /><small className="muted">{t.title} · {g.unit.title}</small><Status rec={rec} /></p>
      </div>

      <section className="panel" aria-labelledby="gr-1">
        <h2 id="gr-1"><i>1</i> Read</h2>
        <p className="gr-form">{g.form}</p>
        <p className="gr-body">{g.tip.body}</p>
        <ul className="gr-examples">
          {g.examples.map(([zh, py, en]) => (
            <li key={zh}>
              <button className="gr-play" onClick={() => speak(zh)} aria-label={`Play: ${zh}`}>🔊</button>
              <div><span className="zh"><Marked zh={zh} g={g} /></span><span className="py">{py}</span><span className="en">{en}</span></div>
            </li>
          ))}
        </ul>
        {g.slip && (
          <div className="gr-slip">
            <h3>Common mistake</h3>
            <p className="zh no"><span aria-label="Wrong">✕</span>{g.slip[0]}</p>
            <p className="zh yes"><span aria-label="Right">✓</span>{g.slip[1]}</p>
            <p className="muted small">{g.slip[2]}</p>
          </div>
        )}
      </section>

      <section className="panel" aria-labelledby="gr-2">
        <h2 id="gr-2"><i>2</i> Practise</h2>
        <p className="muted">Build, write and take down sentences with this pattern.{rec?.drill && ` Last drilled ${ago((Date.now() - rec.drill.t) / 864e5)}: ${Math.round(rec.drill.acc * 100)}%.`}</p>
        <div className="gr-actions">
          <button className="btn primary" onClick={onDrill}>▶ Drill this pattern</button>
          {words.length > 0 && <button className="btn soft" onClick={() => setCards(true)}>Flashcards ({words.length})</button>}
        </div>
      </section>

      <Homework g={g} rec={rec} onChange={onHomework} onAward={onAward} />

      {cards && <Flashcards items={words.map(w => ({ key: w.h, kind: 'word', word: w }))} title={g.title}
        sched={x => state.words[x.word.h]}
        onGrade={(x, grade, ms) => onAnswer(x.word.h, grade > 1, { grade, ms, skill: 'recog' })}
        onFinish={onReviewed} onClose={() => setCards(false)} />}
    </div>
  )
}
