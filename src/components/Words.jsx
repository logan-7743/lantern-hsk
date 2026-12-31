import { useMemo, useState } from 'react'
import { TRACKS, UNITS, ALL_WORDS, GRAMMAR } from '../data/index'
import { TipBody } from './Lesson'
import { speak } from '../lib/speech'
import Flashcards from './Flashcards'
import LevelChips from './LevelChips'

const STATUS = [
  ['all', 'All'], ['new', 'New'], ['learning', 'Learning'], ['strong', 'Strong'], ['grammar', '语法 Grammar words'],
]
const statusOf = st => (!st ? 'new' : st.box >= 4 ? 'strong' : 'learning')

export default function Words({ state, onAnswer, onReviewed, onGrammar }) {
  const [view, setView] = useState('words') // 'words' | 'grammar'
  const [open, setOpen] = useState(null) // grammar point id with its guide expanded
  const [q, setQ] = useState('')
  const [track, setTrack] = useState(state.track)
  const [level, setLevel] = useState('all') // HSK level; also decides what goes into the flashcards
  const [status, setStatus] = useState('all')
  const [cards, setCards] = useState(null) // { words, title, color } while flashcards are open
  const s = q.trim().toLowerCase()
  const list = useMemo(() => ALL_WORDS.filter(w =>
    (track === 'all' || w.track === track) && (level === 'all' || w.level === level) &&
    (status === 'all' || (status === 'grammar' ? w.grammar : statusOf(state.words[w.h]) === status)) &&
    (!s || w.h.includes(s) || w.p.includes(s) || w.e.toLowerCase().includes(s))
  ), [s, track, level, status, state.words])

  const units = UNITS.filter(u => track === 'all' || u.track === track)
  const points = GRAMMAR.filter(g => (track === 'all' || g.track === track) && (level === 'all' || g.level === level) &&
    (!s || g.title.toLowerCase().includes(s) || g.tip.body.toLowerCase().includes(s) || g.unit.title.toLowerCase().includes(s)))
  const gWords = g => g.words.map(h => ALL_WORDS.find(w => w.unit === g.unit.id && w.h === h)).filter(Boolean)
  return (
    <div className="words page">
      <div className="seg words-view">
        <button className={view === 'words' ? 'active' : ''} onClick={() => setView('words')}>字 Words</button>
        <button className={view === 'grammar' ? 'active' : ''} onClick={() => setView('grammar')}>语法 Grammar</button>
      </div>
      <div className="page-head words-head-row">
        <div>
          <h1>{view === 'grammar' ? 'Grammar' : 'Words'}</h1>
          <p className="muted">{view === 'grammar' ? `${points.length} grammar points · open one to read the guide, or drill it` : `${list.length} words · tap any card to hear it`}</p>
        </div>
        {view === 'words' && <button className="btn primary" disabled={!list.length}
          onClick={() => setCards({ words: list, title: `${track === 'all' ? 'All tracks' : TRACKS.find(t => t.id === track)?.title}${level !== 'all' ? ` · HSK ${level}` : ''}${status !== 'all' ? ` · ${status}` : ''}${s ? ` · “${q.trim()}”` : ''}`, color: TRACKS.find(t => t.id === track)?.color })}>
          ▶ Flashcards ({list.length})
        </button>}
      </div>
      <input className="text-in search" placeholder={view === 'grammar' ? 'Search patterns, e.g. 既然, even, 把…' : 'Search hanzi, pinyin or English…'} value={q} onChange={e => setQ(e.target.value)} />
      <div className="filters">
        <div className="chips">
          <button className={`chip ${track === 'all' ? 'active' : ''}`} onClick={() => setTrack('all')}>All tracks</button>
          {TRACKS.map(t => (
            <button key={t.id} className={`chip ${track === t.id ? 'active' : ''}`} style={{ '--accent': t.color }} onClick={() => setTrack(t.id)}>
              <span className="chip-icon">{t.zh}</span>{t.title}
            </button>
          ))}
        </div>
        <LevelChips value={level} onChange={setLevel} />
        {view === 'words' && <div className="chips">
          {STATUS.map(([id, label]) => (
            <button key={id} className={`chip ${status === id ? 'active' : ''}`} onClick={() => setStatus(id)}>{label}</button>
          ))}
        </div>}
      </div>
      {view === 'grammar' && (
        <div className="gram-list">
          {!points.length && <div className="panel empty muted">No grammar points match.</div>}
          {points.map(g => {
            const t = TRACKS.find(x => x.id === g.track)
            const done = state.completed[`${g.unit.id}-1`]
            const ws = gWords(g)
            return (
              <article key={g.id} className={`gram-card ${open === g.id ? 'open' : ''}`} style={{ '--accent': t.color }}>
                <button className="gram-head" onClick={() => setOpen(open === g.id ? null : g.id)} aria-expanded={open === g.id}>
                  <span className="gram-title">{g.title}</span>
                  <span className="gram-meta">
                    <span className={`level l${g.level}`}>HSK {g.level}</span>
                    <small className="muted">{t.title} · {g.unit.title}{done ? ' · ✓ lesson done' : ''}</small>
                  </span>
                  <span className="gram-chev">{open === g.id ? '−' : '+'}</span>
                </button>
                {open === g.id && <div className="gram-body"><TipBody tip={g.tip} /></div>}
                <div className="gram-actions">
                  <button className="btn primary small" onClick={() => onGrammar?.(g)}>▶ Drill this pattern</button>
                  {ws.length > 0 && <button className="btn soft small" onClick={() => setCards({ words: ws, title: g.title, color: t.color })}>Flashcards ({ws.length})</button>}
                </div>
              </article>
            )
          })}
        </div>
      )}
      {view === 'words' && !list.length && <div className="panel empty muted">No words match these filters.</div>}
      {view === 'words' && units.map(u => {
        const ws = list.filter(w => w.unit === u.id)
        if (!ws.length) return null
        const t = TRACKS.find(x => x.id === u.track)
        return (
          <section key={u.id} style={{ '--accent': t.color }}>
            <h3 className="words-unit"><span className="dot" />{u.title} <span className={`level l${u.level}`}>HSK {u.level}</span>{track === 'all' && <small className="muted">{t.title}</small>}
              <button className="btn soft small fc-unit-btn" onClick={() => setCards({ words: ws, title: u.title, color: t.color })}>Flashcards</button></h3>
            <div className="word-grid">
              {ws.map(w => {
                const st = state.words[w.h]
                return (
                  <button key={w.h + u.id} className={`word-card ${statusOf(st)}`} onClick={() => speak(w.h)}>
                    <span className="zh">{w.h}</span>
                    <span className="py">{w.p}</span>
                    <span className="en">{w.e}</span>
                    <span className="strength" title={st ? `${st.s ? `memory ~${Math.round(st.s)} days · ` : ''}✓${st.right} ✗${st.wrong} · next review ${st.due}` : 'not learned yet'}>
                      {[0, 1, 2, 3, 4, 5].map(n => <i key={n} className={st && st.box > n ? 'on' : ''} />)}
                    </span>
                  </button>
                )
              })}
            </div>
          </section>
        )
      })}
      {cards && (
        <div style={{ '--accent': cards.color || 'var(--accent)' }}>
          <Flashcards items={cards.words.map(w => ({ key: w.h, kind: 'word', word: w }))} title={cards.title}
            sched={x => state.words[x.word.h]}
            onGrade={(x, g, ms) => onAnswer(x.word.h, g > 1, { grade: g, ms, skill: 'recog' })}
            onFinish={onReviewed} onClose={() => setCards(null)} />
        </div>
      )}
    </div>
  )
}
