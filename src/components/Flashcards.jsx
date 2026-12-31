import { useBack } from '../lib/nav'
import { useCallback, useEffect, useMemo, useRef, useState } from 'react'
import { UNITS } from '../data/index'
import { examplesOf } from '../lib/examples'
import { dictLoaded, lineWords, loadDict } from '../lib/dict'
import { speak } from '../lib/speech'
import { shuffle } from '../lib/util'
import { preview } from '../lib/fsrs'
import { RIGHT, WRONG, answered } from '../lib/answers'
import './flashcards.css'

// Flashcards for Chinese words and for custom decks, scheduled by FSRS.
// Flip with a click or Space; rate Again / Hard / Good / Easy (1–4). Each button shows when you'll see
// the card next. "Again" cards come back later in the same session. ← → browse without rating.
//
// items: [{ key, kind: 'word', word }] or [{ key, kind: 'card', front, back, note? }]
// practice: a quick drill that is not scheduled, with two buttons, Again and Got it.
// sched(item) -> the item's current FSRS record (or undefined if new); onGrade(item, grade, ms)
const GRADES = [[1, 'Again', 'again'], [2, 'Hard', 'hard'], [3, 'Good', 'good'], [4, 'Easy', 'easy']]
const DRILL = [[1, 'Again', 'again'], [3, 'Got it', 'good']]
const WORD_FRONTS = [['zh', '汉字 first'], ['en', 'English first'], ['audio', 'Audio first']]
const CARD_FRONTS = [['front', 'Front first'], ['back', 'Back first']]

function exampleFor(w) {
  if (!w.unit) return examplesOf(w.h, 1)[0] // a word map word from outside the course
  const u = UNITS.find(x => x.id === w.unit)
  const s = u?.sentences.find(([toks]) => toks.includes(w.h)) || u?.sentences.find(([toks]) => toks.join('').includes(w.h))
  return s ? { zh: s[0].join(''), en: s[1] } : examplesOf(w.h, 1)[0]
}

// The example sentence, every word of it tappable (components/Lookup.jsx) without turning the card. The card's own word is bold.
function Example({ zh, word }) {
  const [dict, setDict] = useState(dictLoaded())
  useEffect(() => { loadDict().then(setDict) }, [])
  const parts = useMemo(() => zh.split(word).flatMap((part, k) => [...(k ? [{ t: word, han: true, me: true }] : []), ...lineWords(part)]), [zh, word, dict])
  return (
    <div className="fc-ex-zh"><span data-lookup>
      {parts.map((x, k) => (x.han ? <span key={k} className={`zw ${x.me ? 'me' : ''}`}>{x.t}</span> : <span key={k}>{x.t}</span>))}
    </span></div>
  )
}

// XP for flashcards: 1 per 2 cards rated, no cap (a 100-card session is worth 50 XP).
export const flashXp = n => Math.ceil(n / 2)

export default function Flashcards({ items, title, sched, onGrade, onFinish, onClose, shuffleDeck = true, practice }) {
  const isWords = items[0]?.kind === 'word'
  const buttons = practice ? DRILL : GRADES
  const [deck, setDeck] = useState(() => (shuffleDeck ? shuffle(items) : items))
  const [i, setI] = useState(0)
  const [flipped, setFlipped] = useState(false)
  const [front, setFront] = useState(isWords ? 'zh' : 'front')
  const [audio, setAudio] = useState(true)
  const [tally, setTally] = useState({ 1: 0, 2: 0, 3: 0, 4: 0 })
  const [dir, setDir] = useState(1)
  const shownAt = useRef(performance.now())
  const startedAt = useRef(Date.now())
  const rated = useRef(0)
  const it = deck[i]
  const done = i >= deck.length
  const w = it?.kind === 'word' ? it.word : null
  const ex = useMemo(() => (w ? exampleFor(w) : null), [w])
  const nexts = useMemo(() => (it && !practice ? preview(sched?.(it)) : []), [it, flipped, sched])

  useEffect(() => {
    shownAt.current = performance.now()
    if (w && (front === 'audio' || (audio && front === 'zh'))) speak(w.h)
  }, [i, deck, front])

  const flip = useCallback(() => {
    if (!it) return
    setFlipped(f => {
      if (!f && w && audio && front === 'en') speak(w.h)
      return !f
    })
  }, [it, w, audio, front])

  const move = useCallback(d => {
    setDir(d)
    setFlipped(false)
    setI(x => Math.max(0, Math.min(deck.length, x + d)))
  }, [deck.length])

  // XP is saved every 10 cards (merged into one history entry per session), so closing the app mid-deck loses nothing.
  const sessionKey = useRef(`flashcards:${Date.now()}`)
  const paid = useRef(0), missed = useRef(0)
  const pay = quiet => {
    const n = rated.current, due = flashXp(n) - paid.current
    if (due <= 0 && quiet) return
    onFinish?.(Math.max(0, due), { key: sessionKey.current, n, acc: (n - missed.current) / n, dur: Date.now() - startedAt.current, quiet, toastXp: flashXp(n) })
    paid.current += Math.max(0, due)
  }
  const grade = useCallback(g => {
    if (!it || !flipped) return
    const ms = performance.now() - shownAt.current
    onGrade?.(it, g, ms)
    const byEar = w && front === 'audio', fromEn = w && front === 'en'
    answered({ s: w ? 'cards' : 'deck', k: byEar ? 'listen' : fromEn || (!w && front === 'back') ? 'produce' : 'recog', v: practice ? 'drill' : 'card', q: w ? w.h : it.front, a: w ? null : it.back,
      o: g > 1 ? RIGHT : WRONG, g, ms, n: it.again || practice }) // practice cards were just missed in a test, so they are second tries
    rated.current++
    if (g === 1) missed.current++
    if (rated.current % 10 === 0) pay(true)
    setTally(t => ({ ...t, [g]: t[g] + 1 }))
    if (g === 1) setDeck(d => [...d, { ...it, again: true }]) // relearn later this session
    move(1)
  }, [it, flipped, onGrade, move])

  // Rated cards always count: closing early still saves the XP for what you did.
  const finish = () => { if (rated.current) pay(false); onClose() }
  useBack(finish)

  useEffect(() => {
    const h = e => {
      if (e.key === 'Escape') return finish()
      if (done) { if (e.key === 'Enter') finish(); return }
      if (e.key === ' ' || e.key === 'Enter') { e.preventDefault(); flip() }
      else if (e.key === 'ArrowRight') move(1)
      else if (e.key === 'ArrowLeft') move(-1)
      else if (buttons[e.key - 1]) grade(buttons[e.key - 1][0])
      else if (e.key === 'p' && w) speak(w.h)
    }
    window.addEventListener('keydown', h)
    return () => window.removeEventListener('keydown', h)
  })

  const wordFace = side => {
    const showZh = side === 'back' || front === 'zh'
    const showEn = side === 'back' || front === 'en'
    return (
      <>
        {side === 'front' && front === 'audio' && (
          <button className="fc-audio" onClick={e => { e.stopPropagation(); speak(w.h) }} aria-label="Play">🔊</button>
        )}
        {showZh && <div className="fc-zh">{w.h}</div>}
        {side === 'back' && <div className="fc-py">{w.p}</div>}
        {showEn && <div className={`fc-en ${side === 'front' ? 'big' : ''}`}>{w.e}</div>}
        {side === 'back' && ex && (
          <div className="fc-ex">
            <Example zh={ex.zh} word={w.h} />
            <div className="fc-ex-en">{ex.en}</div>
          </div>
        )}
      </>
    )
  }
  const cardFace = side => {
    const [a, b] = front === 'front' ? [it.front, it.back] : [it.back, it.front]
    const one = t => (/^[\u2e80-\u9fff]$/.test(t) ? ' glyph' : '')
    return side === 'front'
      ? <div className={`fc-text big${one(a)}`}>{a}</div>
      : <><div className={`fc-text small${one(a)}`}>{a}</div><div className={`fc-text big accent${one(b)}`}>{b}</div>{it.note && <div className="fc-note">{it.note}</div>}</>
  }
  const face = side => (
    <div className={`fc-face ${side}`}>
      {w && !(side === 'front' && front === 'audio') && (
        <button className="fc-play" onClick={e => { e.stopPropagation(); speak(w.h) }} aria-label="Play again" title="Play (P)">🔊</button>
      )}
      {it.again && side === 'front' && <span className="fc-again-tag">again</span>}
      {w ? wordFace(side) : cardFace(side)}
      {side === 'front' && <div className="fc-tap">tap to flip</div>}
    </div>
  )

  return (
    <div className="fc" role="dialog" aria-label="Flashcards">
      <header className="fc-top">
        <button className="icon-btn" onClick={finish} title="Close (Esc)">✕</button>
        <div className="fc-title">{title}</div>
        <div className="fc-bar"><div style={{ width: `${(Math.min(i, deck.length) / Math.max(1, deck.length)) * 100}%` }} /></div>
        <div className="fc-count">{Math.min(i + 1, deck.length)} / {deck.length}</div>
      </header>

      <div className="fc-opts">
        {(isWords ? WORD_FRONTS : CARD_FRONTS).map(([id, label]) => (
          <button key={id} className={`chip small ${front === id ? 'active' : ''}`} onClick={() => { setFront(id); setFlipped(false) }}>{label}</button>
        ))}
        {isWords && <button className={`chip small ${audio ? 'active' : ''}`} onClick={() => setAudio(a => !a)} title="Speak each word">🔊 Auto</button>}
      </div>

      {done ? (
        <div className="fc-done">
          <div className="done-badge">完</div>
          <h2>{rated.current ? 'Session done' : 'End of deck'}</h2>
          {rated.current > 0 && <div className="fc-xp">+{flashXp(rated.current)} XP</div>}
          {rated.current > 0 && (
            <div className="fc-tally">
              {buttons.map(([g, label, cls]) => <span key={g} className={`fc-tally-item ${cls}`}><b>{tally[g]}</b>{label}</span>)}
            </div>
          )}
          <p className="muted small">{practice ? 'Quick practice: this does not change your review schedule.' : "Everything you rated is scheduled: you'll see each card again right before you'd forget it."}</p>
          <div className="fc-done-btns">
            <button className="btn primary" onClick={finish}>Done</button>
          </div>
        </div>
      ) : (
        <>
          <div className="fc-stage">
            <button className="fc-side prev" onClick={() => move(-1)} disabled={i === 0} aria-label="Previous">‹</button>
            <div key={i + it.key} className={`fc-card-wrap dir-${dir > 0 ? 'next' : 'prev'}`}>
              <div className={`fc-card ${flipped ? 'flipped' : ''}`} role="button" onClick={flip}>
                {face('front')}
                {face('back')}
              </div>
            </div>
            <button className="fc-side next" onClick={() => move(1)} aria-label="Next">›</button>
          </div>

          <footer className="fc-foot">
            {flipped ? buttons.map(([g, label, cls], k) => (
              <button key={g} className={`fc-grade ${cls}`} onClick={() => grade(g)}>
                <span className="fc-grade-label">{label}</span>
                {!practice && <span className="fc-grade-ivl">{nexts[k]}</span>}
                <kbd>{k + 1}</kbd>
              </button>
            )) : (
              <button className="btn primary fc-flip" onClick={flip}>Show answer <kbd>Space</kbd></button>
            )}
          </footer>
          <div className="fc-hint muted">Space flip · 1–{buttons.length} rate · ← → browse{w ? ' · P play' : ''}</div>
        </>
      )}
    </div>
  )
}
