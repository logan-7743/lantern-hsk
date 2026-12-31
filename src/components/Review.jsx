import { useMemo, useState } from 'react'
import { TRACKS, TRACK_BY_ID, ALL_WORDS, UNITS, WORD_BY_ID } from '../data/index'
import { isDue } from '../lib/fsrs'
import { newToday } from '../lib/store'
import Flashcards from './Flashcards'
import LevelChips from './LevelChips'
import Modal from './Modal'
import { STARTER_DECKS } from '../data/decks'
import { parseCards, cardsToText as toText } from '../lib/cards'
import './review.css'

// Review hub: one FSRS schedule across the whole app. Chinese words from every track, plus your own decks.
const DAY = 864e5
export default function Review({ state, onAnswer, onGradeCard, onReviewed, onSaveDeck, onDeleteDeck }) {
  const [session, setSession] = useState(null) // { items, title, color }
  const [editing, setEditing] = useState(null) // deck being edited (or {} for new)
  const [scope, setScope] = useState('all')
  const [level, setLevel] = useState('all')
  const now = Date.now()

  const studied = useMemo(() => Object.entries(state.words).filter(([h]) => WORD_BY_ID[h]), [state.words])
  const allDue = useMemo(() => studied.filter(([, w]) => isDue(w, now)).sort((a, b) => (a[1].dueAt ?? 0) - (b[1].dueAt ?? 0)).map(([h]) => WORD_BY_ID[h]), [studied])
  const atLevel = w => level === 'all' || w.level === level
  const inScope = w => scope === 'all' || w.track === scope
  const dueWords = allDue.filter(w => atLevel(w) && inScope(w))
  const dueIn = id => allDue.filter(w => atLevel(w) && (id === 'all' || w.track === id)).length
  const dueTotal = allDue.length

  // New words: unseen words in unit order for the chosen track (or the active one), within today's limit.
  const newTrack = scope === 'all' ? state.track : scope
  const newLeft = Math.max(0, (state.settings.newPerDay ?? 15) - newToday(state))
  const newPool = UNITS.filter(u => u.track === newTrack).flatMap(u => ALL_WORDS.filter(w => w.unit === u.id && atLevel(w) && !state.words[w.h]))
  const lvl = level === 'all' ? '' : ` · HSK ${level}`
  const newWords = newPool.slice(0, newLeft)

  const deckStats = d => {
    const keys = d.cards.map(c => `${d.id}:${c.id}`)
    return { due: keys.filter(k => state.cards?.[k] && isDue(state.cards[k], now)).length, fresh: keys.filter(k => !state.cards?.[k]).length }
  }
  const cardsDue = (state.decks || []).reduce((a, d) => a + deckStats(d).due, 0)

  // 14-day forecast of reviews (words + deck cards).
  const forecast = useMemo(() => {
    const days = Array.from({ length: 14 }, () => 0)
    const add = r => { if (!r?.dueAt) return; const k = Math.max(0, Math.floor((r.dueAt - now) / DAY) + (r.dueAt <= now ? 0 : 1)); if (k < 14) days[k]++ }
    studied.forEach(([, w]) => add(w))
    Object.values(state.cards || {}).forEach(add)
    return days
  }, [studied, state.cards])
  const peak = Math.max(1, ...forecast)

  const studyWords = (words, title, color) => words.length && setSession({ title, color, items: words.map(w => ({ key: w.h, kind: 'word', word: w })) })
  const studyDeck = (d, all = false) => {
    const items = d.cards.filter(c => {
      const r = state.cards?.[`${d.id}:${c.id}`]
      return all || !r || isDue(r, now)
    }).slice(0, all ? 500 : 200).map(c => ({ key: `${d.id}:${c.id}`, kind: 'card', ...c }))
    if (items.length) setSession({ title: d.name, color: d.color, items })
  }
  const grade = (it, g, ms) => it.kind === 'word' ? onAnswer(it.word.h, g > 1, { grade: g, ms, skill: 'recog' }) : onGradeCard(it.key, g)
  const sched = it => (it.kind === 'word' ? state.words[it.word.h] : state.cards?.[it.key])

  return (
    <div className="review page">
      <div className="page-head">
        <h1>Review <span className="review-zh">复习</span></h1>
        <p className="muted">One schedule for everything you study. Each card comes back right before you'd forget it (FSRS).</p>
      </div>

      <section className="review-hero card">
        <div className="review-big">
          <div className="review-num">{dueTotal + cardsDue}</div>
          <div className="review-num-label">due now</div>
        </div>
        <div className="review-actions">
          <div className="chips">
            <button className={`chip ${scope === 'all' ? 'active' : ''}`} onClick={() => setScope('all')}>All tracks · {dueIn('all')}</button>
            {TRACKS.map(t => (
              <button key={t.id} className={`chip ${scope === t.id ? 'active' : ''}`} style={{ '--accent': t.color }} onClick={() => setScope(t.id)}>
                <span className="chip-icon">{t.zh}</span>{dueIn(t.id)}
              </button>
            ))}
          </div>
          <LevelChips value={level} onChange={setLevel} count={l => allDue.filter(w => inScope(w) && (l === 'all' || w.level === l)).length} />
          <div className="review-btns">
            <button className="btn primary" disabled={!dueWords.length}
              onClick={() => studyWords(dueWords, `Due review · ${scope === 'all' ? 'All tracks' : TRACK_BY_ID[scope].title}${lvl}`, TRACK_BY_ID[scope]?.color)}>
              {dueWords.length ? `Review ${dueWords.length} due word${dueWords.length > 1 ? 's' : ''}` : 'Nothing due 🎉'}
            </button>
            <button className="btn" disabled={!newWords.length}
              onClick={() => studyWords(newWords, `New words · ${TRACK_BY_ID[newTrack].title}${lvl}`, TRACK_BY_ID[newTrack].color)}
              title={`Up to ${state.settings.newPerDay ?? 15} new words a day (Settings)`}>
              {newLeft === 0 ? 'New-word limit reached today' : newWords.length ? `Learn ${newWords.length} new · ${TRACK_BY_ID[newTrack].title}${lvl}` : `No new words left in ${TRACK_BY_ID[newTrack].title}${lvl}`}
            </button>
          </div>
        </div>
        <div className="review-forecast" title="Reviews due over the next two weeks">
          <div className="review-forecast-bars">
            {forecast.map((n, k) => (
              <div key={k} className="review-bar" title={`${k === 0 ? 'Today' : `In ${k} day${k > 1 ? 's' : ''}`}: ${n}`}>
                <span style={{ height: `${(n / peak) * 100}%` }} className={k === 0 ? 'today' : ''} />
              </div>
            ))}
          </div>
          <div className="review-forecast-axis"><span>today</span><span>+7d</span><span>+13d</span></div>
        </div>
      </section>

      <div className="review-decks-head">
        <h2>My decks</h2>
        <button className="btn soft small" onClick={() => setEditing({})}>+ New deck</button>
      </div>
      <p className="muted small review-sub">Flashcards on anything: countries, vocab from a show, exam facts. Same scheduler as your Chinese.</p>

      <div className="deck-grid">
        {(state.decks || []).map((d, k) => {
          const st = deckStats(d)
          return (
            <div key={d.id} className="deck-card card" style={{ '--accent': d.color, animationDelay: `${k * 30}ms` }}>
              <div className="deck-emoji">{d.emoji || '🗂️'}</div>
              <div className="deck-info">
                <b>{d.name}</b>
                <span className="muted small">{d.cards.length} cards · <span className={st.due ? 'deck-due' : ''}>{st.due} due</span> · {st.fresh} new</span>
              </div>
              <div className="deck-btns">
                <button className="btn primary small" disabled={!st.due && !st.fresh} onClick={() => studyDeck(d)}>{st.due || st.fresh ? 'Study' : 'Done ✓'}</button>
                <button className="btn soft small" onClick={() => studyDeck(d, true)} title="Go through every card">All</button>
                <button className="btn soft small" onClick={() => setEditing(d)} title="Edit">✎</button>
              </div>
            </div>
          )
        })}
        {STARTER_DECKS.filter(sd => !(state.decks || []).some(d => d.id === sd.id)).map(sd => (
          <button key={sd.id} className="deck-card card starter" onClick={() => onSaveDeck({ ...sd, created: Date.now() })}>
            <div className="deck-emoji">{sd.emoji}</div>
            <div className="deck-info"><b>{sd.name}</b><span className="muted small">{sd.cards.length} cards · starter deck</span></div>
            <span className="deck-add">+ Add</span>
          </button>
        ))}
      </div>

      {editing && (
        <DeckEditor deck={editing} onClose={() => setEditing(null)}
          onSave={d => { onSaveDeck(d); setEditing(null) }}
          onDelete={editing.id ? () => { onDeleteDeck(editing.id); setEditing(null) } : null} />
      )}

      {session && (
        <div style={{ '--accent': session.color || 'var(--accent)' }}>
          <Flashcards items={session.items} title={session.title} sched={sched} onGrade={grade}
            onFinish={onReviewed} onClose={() => setSession(null)}
            shuffleDeck={session.items[0]?.kind === 'card'} />
        </div>
      )}
    </div>
  )
}

const EMOJIS = ['🗂️', '🌍', '🧠', '📚', '🎬', '🧪', '🗺️', '💼', '🍜', '✈️', '🎵', '⚽️']
function DeckEditor({ deck, onSave, onDelete, onClose }) {
  const [name, setName] = useState(deck.name || '')
  const [emoji, setEmoji] = useState(deck.emoji || '🗂️')
  const [text, setText] = useState(deck.cards ? toText(deck.cards) : '')
  const [confirmDel, setConfirmDel] = useState(false)
  const cards = parseCards(text)
  const save = () => onSave({ id: deck.id || 'd' + Date.now().toString(36), created: deck.created || Date.now(), color: deck.color || '#5b5bd6', name: name.trim() || 'Untitled deck', emoji, cards })
  return (
    <Modal onClose={onClose}>
      <div className="deck-editor">
        <h3>{deck.id ? 'Edit deck' : 'New deck'}</h3>
        <div className="deck-emojis">
          {EMOJIS.map(e => <button key={e} className={`deck-emoji-pick ${emoji === e ? 'active' : ''}`} onClick={() => setEmoji(e)}>{e}</button>)}
        </div>
        <input className="text-in" placeholder="Deck name, e.g. Countries & capitals" value={name} onChange={e => setName(e.target.value)} autoFocus />
        <textarea className="text-in deck-text" rows={10} value={text} onChange={e => setText(e.target.value)}
          placeholder={'One card per line:  front | back | optional note\nFrance | Paris\nJapan | Tokyo | Largest metro area in the world\n\nOr paste a tab-separated Anki export.'} />
        <div className="muted small">{cards.length} card{cards.length === 1 ? '' : 's'}. Editing a card's back keeps its schedule; changing its front makes it a new card.</div>
        <div className="deck-editor-btns">
          {onDelete && (confirmDel
            ? <button className="btn danger" onClick={onDelete}>Really delete “{deck.name}”?</button>
            : <button className="btn soft" onClick={() => setConfirmDel(true)}>Delete deck</button>)}
          <span style={{ flex: 1 }} />
          <button className="btn soft" onClick={onClose}>Cancel</button>
          <button className="btn primary" disabled={!cards.length} onClick={save}>Save deck</button>
        </div>
      </div>
    </Modal>
  )
}
