import { useEffect, useRef, useState } from 'react'
import { TRACKS, TRACK_BY_ID, STORIES } from '../data/index'
import { BOOKS } from '../data/books/index'
import Cinema from './Cinema'
import { speak, speakAsync, stop } from '../lib/speech'
import { dictLoaded, loadDict } from '../lib/dict'
import { storyVoiceRoles } from '../lib/voices'
import { sfx } from '../lib/sfx'
import { confetti } from '../lib/confetti'
import { DUNNO, RIGHT, WRONG, answered } from '../lib/answers'
import StoryLine, { sideOf } from './StoryLine'

// One book: its chapters in order, each with the videos that go with it. The next unread chapter is marked.
function Book({ book, state, onOpen, onAward, onAddReview }) {
  const [cinema, setCinema] = useState(null)
  const read = book.chapters.filter(c => state.stories[c.id]).length
  const upNext = book.chapters.find(c => !state.stories[c.id])
  return (
    <section className="book" style={{ '--accent': book.color }}>
      <div className="book-head">
        <span className="book-zh">{book.zh}</span>
        <div>
          <h2>{book.title}</h2>
          <p className="muted small">{book.sub} · HSK {book.level} · {read} of {book.chapters.length} chapters read</p>
          <p className="book-blurb">{book.blurb}</p>
        </div>
        {upNext && <button className="btn primary" onClick={() => onOpen(upNext)}>{read ? 'Continue' : 'Start'} · 第{upNext.n}章 →</button>}
      </div>
      <ol className="book-chapters">
        {book.chapters.map(c => {
          const done = state.stories[c.id]
          return (
            <li key={c.id} className={done ? 'done' : c === upNext ? 'next' : ''}>
              <button className="book-ch" onClick={() => onOpen(c)}>
                <span className="book-n">{done ? '✓' : c.n}</span>
                <span className="book-ch-text"><b className="book-ch-zh">{c.zh}</b><span>{c.title}</span></span>
                <small className="muted">{done ? `${Math.round(done.best * 100)}%` : `${c.items.filter(i => !i.q).length} lines`}</small>
              </button>
              {c.videos.length > 0 && (
                <div className="book-videos">
                  {c.videos.map(v => <button key={v.id} className="chip small" title={v.why} onClick={() => setCinema({ items: c.videos, start: c.videos.indexOf(v), autostart: true, label: `${book.zh} · 第${c.n}章` })}>▶ {v.topic}{v.minutes ? ` · ${v.minutes} min` : ''}</button>)}
                </div>
              )}
            </li>
          )
        })}
      </ol>
      {cinema && <Cinema {...cinema} lvlOf={() => book.level} onAward={onAward} state={state} onAddReview={onAddReview} onClose={() => setCinema(null)} />}
    </section>
  )
}

export function StoryList({ state, onOpen, onAward, onAddReview }) {
  const [track, setTrack] = useState('all')
  const [level, setLevel] = useState(0)
  const list = STORIES.filter(s => (track === 'all' || s.track === track) && (!level || s.level === level))
  const read = STORIES.filter(s => state.stories[s.id]).length
  return (
    <div className="stories page">
      <div className="page-head">
        <h1>Stories</h1>
        <p className="muted">{read} of {STORIES.length} read · short dialogues with audio, glosses and questions. Every story is open; pick any.</p>
      </div>
      {BOOKS.map(b => <Book key={b.id} book={b} state={state} onOpen={onOpen} onAward={onAward} onAddReview={onAddReview} />)}
      <h2 className="book-rest">Short stories</h2>
      <div className="filters">
        <div className="chips">
          <button className={`chip ${track === 'all' ? 'active' : ''}`} onClick={() => setTrack('all')}>All</button>
          {TRACKS.map(t => (
            <button key={t.id} className={`chip ${track === t.id ? 'active' : ''}`} onClick={() => setTrack(t.id)}>
              <span className="chip-icon">{t.zh}</span>{t.title}
            </button>
          ))}
        </div>
        <div className="chips">
          {[[0, 'Any level'], [3, 'HSK 3'], [4, 'HSK 4'], [5, 'HSK 5']].map(([v, l]) => (
            <button key={v} className={`chip ${level === v ? 'active' : ''}`} onClick={() => setLevel(v)}>{l}</button>
          ))}
        </div>
      </div>
      <div className="story-grid">
        {list.map((s, k) => {
          const done = state.stories[s.id]
          const t = TRACK_BY_ID[s.track]
          const lines = s.items.filter(i => !i.q).length
          return (
            <button key={s.id} className={`story-card ${done ? 'done' : ''}`} style={{ '--accent': t.color, animationDelay: `${k * 30}ms` }} onClick={() => onOpen(s)}>
              <div className="story-cover">
                <span className="story-zh">{s.zh}</span>
                <span className="story-glyph">{t.zh}</span>
                {done && <span className="story-done">✓ {Math.round(done.best * 100)}%</span>}
              </div>
              <div className="story-meta">
                <b>{s.title}</b>
                <span className="muted small">{t.title} · <span className={`level l${s.level}`}>HSK {s.level}</span> · {lines} lines</span>
              </div>
            </button>
          )
        })}
      </div>
    </div>
  )
}

// onNext (a chapter of a book that has one after it): finish and open the next chapter.
export function StoryPlayer({ story, showPinyin, autoplay, onFinish, onQuit, onCost, onDictate, onNext }) {
  const [shown, setShown] = useState(1)
  const [answers, setAnswers] = useState({}) // itemIndex -> chosen option, -1 = "I don’t know" (a miss)
  const [showEn, setShowEn] = useState(false)
  const [py, setPy] = useState(showPinyin)
  const [dict, setDict] = useState(dictLoaded()) // with the dictionary in memory, words outside the course are grouped too
  useEffect(() => { loadDict().then(setDict) }, [])
  const [finished, setFinished] = useState(false)
  const endRef = useRef()
  const items = story.items
  const track = TRACK_BY_ID[story.track]
  const current = items[shown - 1]
  const blocked = current?.q && answers[shown - 1] == null
  const atEnd = shown >= items.length && !blocked
  const [roles] = useState(() => storyVoiceRoles(story))

  // Auto: the story plays itself. Each line is read, then the next one appears and scrolls into view;
  // it waits at a question until you answer, and stops if you tap a word or press pause.
  const [auto, setAuto] = useState(false)
  useEffect(() => () => stop(), []) // leaving the story stops the audio
  const lastShown = useRef(0)
  useEffect(() => {
    const isNew = lastShown.current !== shown
    lastShown.current = shown
    endRef.current?.scrollIntoView({ behavior: 'smooth', block: 'end' })
    if (auto) {
      if (!current?.zh) return
      let live = true
      const began = Date.now()
      const dwell = [...current.zh].length * 170 // if the audio can't play, still leave time to read the line
      speakAsync(current.zh, 0.9, roles[current.s]).then(ok => {
        if (ok) setTimeout(() => live && setShown(n => (n === shown && n < items.length ? n + 1 : n)), Math.max(350, dwell - (Date.now() - began)))
      })
      return () => { live = false }
    }
    if (isNew && autoplay && current?.zh) speak(current.zh, 0.9, roles[current.s])
  }, [shown, auto])
  useEffect(() => {
    endRef.current?.scrollIntoView({ behavior: 'smooth', block: 'end' })
    if (!auto || !current?.q || answers[shown - 1] == null) return
    const t = setTimeout(() => setShown(n => (n === shown && n < items.length ? n + 1 : n)), 1400)
    return () => clearTimeout(t)
  }, [answers, auto])

  const [qEn, setQEn] = useState({}) // questions switched to English, by item index

  const questions = items.map((it, i) => [it, i]).filter(([it]) => it.q)
  const correct = questions.filter(([it, i]) => answers[i] === it.answer).length
  const accuracy = questions.length ? correct / questions.length : 1
  const xp = 15 + Math.round(10 * accuracy)

  useEffect(() => { onCost?.(finished ? { finish: () => onFinish(xp, accuracy) } : shown > 2 ? { ask: true } : null) }, [finished, shown > 2])

  function advance() {
    if (blocked) return
    if (finished) return onFinish(xp, accuracy)
    if (atEnd) { setFinished(true); sfx.complete(); confetti([track.color, '#f5c542', '#ffffff', '#16a085']); return }
    setShown(n => n + 1)
  }
  const advRef = useRef(); advRef.current = advance
  useEffect(() => {
    const h = e => {
      if (e.key === 'Escape') return onQuit()
      if (e.key === 'Enter' || e.key === ' ') { e.preventDefault(); advRef.current() }
    }
    window.addEventListener('keydown', h)
    return () => window.removeEventListener('keydown', h)
  }, [])

  function answer(i, k) {
    setAnswers(x => ({ ...x, [i]: k }))
    const it = items[i], opt = n => it.oz?.[n] || it.options[n]
    answered({ s: 'story', k: 'read', q: it.qz || it.q, a: opt(it.answer), o: k === it.answer ? RIGHT : k < 0 ? DUNNO : WRONG, c: k < 0 ? null : opt(k), l: story.level })
    k === items[i].answer ? sfx.correct() : sfx.wrong()
  }

  return (
    <div className="lesson story" style={{ '--accent': story.color || track.color }}>
      <header className="lesson-top">
        <button className="icon-btn" onClick={onQuit} title="Quit (Esc)" aria-label="Quit">✕</button>
        <div className="bar"><div style={{ width: `${(shown / items.length) * 100}%` }}><span className="bar-shine" /></div></div>
        <div className="story-toggles">
          <button className={`chip small ${auto ? 'active' : ''}`} onClick={() => { if (auto) stop(); setAuto(a => !a) }} title="Play the whole story hands-free: each line is read, then the next one scrolls in">{auto ? '⏸ Auto' : '▶ Auto'}</button>
          <button className={`chip small ${py ? 'active' : ''}`} onClick={() => setPy(v => !v)}>拼音</button>
          <button className={`chip small ${showEn ? 'active' : ''}`} onClick={() => setShowEn(v => !v)}>EN</button>
          {onDictate && <button className="chip small" onClick={onDictate} title="Hear each line and type it">听写 Dictate</button>}
        </div>
      </header>
      <main className="lesson-body story-body">
        <div className="story-hero">
          <span className="story-hero-zh">{story.zh}</span>
          <h2>{story.title}</h2>
          <span className="muted small">{story.book ? `${story.bookZh} ${story.bookTitle} · Chapter ${story.n}` : track.title} · HSK {story.level}</span>
        </div>
        {items.slice(0, shown).map((it, i) => it.q ? (
          <div key={i} className="story-q">
            <div className="story-q-head">
              <div className="eyebrow">问题 Question</div>
              {it.qz && <button className={`chip small ${qEn[i] || showEn ? 'active' : ''}`} onClick={() => setQEn(m => ({ ...m, [i]: !m[i] }))} title="Show the English">EN</button>}
            </div>
            {it.qz ? <>
              <b className="story-q-zh" onClick={() => speak(it.qz)}>{it.qz}</b>
              {(qEn[i] || showEn) && <div className="muted small">{it.q}</div>}
            </> : <b>{it.q}</b>}
            <div className="options list">
              {it.options.map((o, k) => {
                const a = answers[i]
                const st = a == null ? '' : k === it.answer ? 'right' : k === a ? 'wrong' : 'dim'
                const zh = it.oz?.[k]
                return <button key={k} className={`option ${st}`} disabled={a != null} onClick={() => answer(i, k)}>
                  {zh ? <span className="opt-bi"><span className="opt-zh-line">{zh}</span>{(qEn[i] || showEn || a != null) && <small className="muted">{o}</small>}</span> : o}
                </button>
              })}
            </div>
            {answers[i] == null && <button className="btn soft idk" onClick={() => answer(i, -1)}>I don’t know</button>}
          </div>
        ) : (
          <StoryLine key={i} it={it} side={sideOf(story, it.s)} voice={roles[it.s]} py={py} showEn={showEn} dict={dict} />
        ))}
        {finished && (
          <div className="story-end">
            <div className="done-badge">完</div>
            <h3>{story.book ? `Chapter ${story.n} complete` : 'Story complete'}</h3>
            <p className="muted">{questions.length ? `${correct} of ${questions.length} questions right · ` : ''}+{xp} XP</p>
            {story.words?.length > 0 && <div className="book-words">{story.words.map(([h, p, e]) => <button key={h} onClick={() => speak(h)}><b>{h}</b><span>{p}</span><small>{e}</small></button>)}</div>}
            {onNext && <button className="btn primary" onClick={() => onNext(xp, accuracy)}>Next chapter →</button>}
            {onDictate && <button className="btn" onClick={() => { onFinish(xp, accuracy, true); onDictate() }}>听写 Now dictate it: type every line you hear</button>}
          </div>
        )}
        <div ref={endRef} className="story-tail" />
      </main>
      <footer className="lesson-foot">
        <div className="foot-inner">
          <div className="feedback">
            <span className="muted small">Tap any word for its meaning<span className="kbd-hint"> · Enter to continue</span></span>
          </div>
          <button className="btn primary" disabled={blocked} onClick={advance}>
            {finished ? 'Collect XP' : atEnd ? 'Finish' : blocked ? 'Answer to continue' : 'Continue'}
          </button>
        </div>
      </footer>
    </div>
  )
}
