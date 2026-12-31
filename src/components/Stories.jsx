import { useEffect, useMemo, useRef, useState } from 'react'
import { TRACKS, TRACK_BY_ID, STORIES, SPEAKERS } from '../data/index'
import { speak, speakAsync, stop } from '../lib/speech'
import { dictLoaded, lineWords, loadDict } from '../lib/dict'
import { storyVoiceRoles } from '../lib/voices'
import { sfx } from '../lib/sfx'
import { confetti } from '../lib/confetti'
import { DUNNO, RIGHT, WRONG, answered } from '../lib/answers'

export function StoryList({ state, onOpen }) {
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

const AVATAR_COLORS = ['#e8833a', '#2d8fd5', '#16a085', '#d6468a', '#5b5bd6', '#c99a2e', '#e04f3c']
const avatarColor = name => AVATAR_COLORS[[...name].reduce((a, c) => a + c.charCodeAt(0), 0) % AVATAR_COLORS.length]

export function StoryPlayer({ story, showPinyin, autoplay, onFinish, onQuit, onCost, onDictate }) {
  const [shown, setShown] = useState(1)
  const [answers, setAnswers] = useState({}) // itemIndex -> chosen option, -1 = "I don’t know" (a miss)
  const [showEn, setShowEn] = useState(false)
  const [py, setPy] = useState(showPinyin)
  const [dict, setDict] = useState(dictLoaded()) // with the dictionary in memory, words outside the course are grouped too
  useEffect(() => { loadDict().then(setDict) }, [])
  const [finished, setFinished] = useState(false)
  const endRef = useRef()
  const items = story.items
  const lines = useMemo(() => items.map(it => it.zh && lineWords(it.zh, it.py)), [story, dict])
  const track = TRACK_BY_ID[story.track]
  const current = items[shown - 1]
  const blocked = current?.q && answers[shown - 1] == null
  const atEnd = shown >= items.length && !blocked
  const speakers = [...new Set(items.filter(i => i.s).map(i => i.s))]
  const [roles] = useState(() => storyVoiceRoles(story))
  const side = name => (speakers.indexOf(name) % 2 === 0 ? 'left' : 'right')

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
    <div className="lesson story" style={{ '--accent': track.color }}>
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
          <span className="muted small">{track.title} · HSK {story.level}</span>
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
          <div key={i} className={`story-line ${side(it.s)}`}>
            <div className="avatar" style={{ background: avatarColor(it.s) }} title={`${it.s} · ${SPEAKERS[it.s] || ''}`}>{[...it.s].slice(-1)[0]}</div>
            <div className="bubble-wrap">
              <div className="speaker-name">{it.s} <small>{SPEAKERS[it.s]}</small></div>
              <div className="bubble">
                <div className="line-zh">
                  {(lines[i] || []).map((w, k) => (w.han
                    ? <span key={k} className={`zw ${w.course ? 'course' : ''}`} onClick={() => speak(w.t)}>{w.t}</span>
                    : <span key={k}>{w.t}</span>))}
                </div>
                {py && <div className="line-py">{it.py}</div>}
                {showEn ? <div className="line-en">{it.en}</div>
                  : <details className="line-en"><summary>translate</summary>{it.en}</details>}
                <button className="play" onClick={() => speak(it.zh, 0.9, roles[it.s])} title="Play">🔊</button>
              </div>
            </div>
          </div>
        ))}
        {finished && (
          <div className="story-end">
            <div className="done-badge">完</div>
            <h3>Story complete</h3>
            <p className="muted">{questions.length ? `${correct} of ${questions.length} questions right · ` : ''}+{xp} XP</p>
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
