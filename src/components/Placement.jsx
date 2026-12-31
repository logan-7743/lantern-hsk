import { useEffect, useRef, useState } from 'react'
import { TRACKS, TRACK_BY_ID } from '../data/index'
import { PLACEMENT } from '../data/placement/index'
import { buildStage, nextLevel, summarize, reportText, LEVELS, START_LEVEL, SKILLS, SOLID } from '../lib/placement'
import { speak } from '../lib/speech'
import { sfx } from '../lib/sfx'
import { confetti } from '../lib/confetti'
import { DUNNO, RIGHT, WRONG, answered } from '../lib/answers'
import Modal from './Modal'

// ---------- overview page ----------
export function PlacementPage({ state, onStart }) {
  const [copied, setCopied] = useState(false)
  const [details, setDetails] = useState(null)
  const taken = TRACKS.filter(t => state.placement?.[t.id]).length
  function copy() {
    navigator.clipboard.writeText(reportText(state.placement || {}, TRACKS)).then(() => { setCopied(true); setTimeout(() => setCopied(false), 2000) })
  }
  return (
    <div className="placement page">
      <div className="page-head">
        <h1>Placement</h1>
        <p className="muted">
          A short adaptive test per track, about 5 minutes and 14–21 questions. It starts at HSK 3, moves up if you do well and down if
          you struggle, and finds your level in that topic. Use <b>I don't know</b> rather than guessing: guesses make the result less accurate.
        </p>
      </div>
      <div className="placement-bar">
        <span><b>{taken}</b> of {TRACKS.length} tracks tested</span>
        <button className="btn soft small" disabled={!taken} onClick={copy}>{copied ? '✓ Copied' : '📋 Copy results'}</button>
      </div>
      <div className="placement-grid">
        {TRACKS.map((t, k) => {
          const r = state.placement?.[t.id]
          return (
            <div key={t.id} className={`pl-card ${r ? 'has' : ''}`} style={{ '--accent': t.color, animationDelay: `${k * 50}ms` }}>
              <div className="pl-top">
                <span className="track-glyph">{t.zh}</span>
                <div>
                  <b>{t.title}</b>
                  <div className="muted small">{t.blurb}</div>
                </div>
              </div>
              {r ? (
                <>
                  <div className="pl-result">
                    <div className="pl-level">{r.label}</div>
                    <div className="pl-score"><Gauge value={r.score} /><span>score {r.score}</span></div>
                  </div>
                  <p className="muted small pl-note">{r.note}</p>
                  <div className="pl-actions">
                    <button className="btn soft small" onClick={() => setDetails(t.id)}>Details</button>
                    <button className="btn soft small" onClick={() => onStart(t.id)}>Retake</button>
                  </div>
                </>
              ) : (
                <div className="pl-actions">
                  <button className="btn primary" disabled={!PLACEMENT[t.id]?.length} onClick={() => onStart(t.id)}>Take test →</button>
                  <span className="muted small">~5 min</span>
                </div>
              )}
            </div>
          )
        })}
      </div>
      {details && (
        <Modal onClose={() => setDetails(null)} accent={TRACK_BY_ID[details].color}>
          <ResultDetails track={TRACK_BY_ID[details]} r={state.placement[details]} />
        </Modal>
      )}
    </div>
  )
}

// Score gauge: position on the HSK 1–6 scale.
function Gauge({ value }) {
  const p = Math.max(0, Math.min(1, (value - 1) / 5))
  return <span className="gauge"><i style={{ width: `${p * 100}%` }} /></span>
}

function ResultDetails({ track, r }) {
  const missed = r.answers.filter(a => !a.correct)
  return (
    <div className="pl-details">
      <div className="eyebrow">Placement · {track.title}</div>
      <h2>{r.label} <small className="muted">score {r.score}</small></h2>
      <p>{r.note}</p>
      <h4 className="modal-sub">By level</h4>
      {LEVELS.map(l => {
        const b = r.byLevel[l]
        return (
          <div key={l} className="skill-row wide">
            <span className="level-chip">HSK {l}</span>
            <span className="skill-bar"><i className={b && b.c / b.t >= SOLID ? 'solid' : ''} style={{ width: `${b ? (b.c / b.t) * 100 : 0}%` }} /></span>
            <b>{b ? `${b.c}/${b.t}` : '—'}</b>
          </div>
        )
      })}
      <h4 className="modal-sub">By skill</h4>
      {SKILLS.map(([k, name]) => {
        const b = r.bySkill[k]
        return (
          <div key={k} className="skill-row wide">
            <span className="level-chip">{name}</span>
            <span className="skill-bar"><i style={{ width: `${b ? (b.c / b.t) * 100 : 0}%` }} /></span>
            <b>{b ? `${b.c}/${b.t}` : '—'}</b>
          </div>
        )
      })}
      {missed.length > 0 && (
        <>
          <h4 className="modal-sub">Missed ({missed.length})</h4>
          <div className="missed-list">
            {missed.map((a, k) => (
              <div key={k} className="missed">
                <span className="level-chip">HSK {a.level} · {a.skill}</span>
                <div className="missed-prompt">{a.prompt}</div>
                <div className="small">✓ {a.right}{a.chose ? <span className="muted"> · you chose {a.chose}</span> : <span className="muted"> · skipped</span>}</div>
              </div>
            ))}
          </div>
        </>
      )}
      <p className="muted small">Taken {new Date(r.date).toLocaleString()}</p>
    </div>
  )
}

// ---------- test runner ----------
const TYPE_PROMPT = {
  meaning: 'What does this word mean?',
  reverse: 'Which word means…',
  listen: 'What did you hear?',
  reading: 'Read and answer',
  cloze: 'Fill in the blank',
}

const PLACE_SKILL = { vocab: 'recog', listening: 'listen', reading: 'read', grammar: 'grammar' }
function promptText(it) {
  return it.type === 'meaning' ? it.zh : it.type === 'reverse' ? it.en : it.type === 'listen' ? it.audio
    : it.type === 'reading' ? `${it.zh} (${it.q})` : it.zh
}

export function PlacementTest({ trackId, autoplay, onDone, onQuit, onCost }) {
  const track = TRACK_BY_ID[trackId]
  const bank = PLACEMENT[trackId]
  const [level, setLevel] = useState(START_LEVEL)
  const [visited, setVisited] = useState([START_LEVEL])
  const [stage, setStage] = useState(() => buildStage(bank, START_LEVEL))
  const [k, setK] = useState(0)
  const [sel, setSel] = useState(null)
  const [answers, setAnswers] = useState([])
  const [result, setResult] = useState(null)
  const [stageNo, setStageNo] = useState(1)
  const it = stage[k]
  useEffect(() => { onCost?.(result ? { finish: () => onDone(result) } : answers.length ? { ask: true } : null) }, [answers.length, result])

  useEffect(() => {
    setSel(null)
    if (autoplay && it?.type === 'listen') setTimeout(() => speak(it.audio), 250)
  }, [it?.id, stageNo])

  function submit(choice) {
    const correct = choice === it.answer
    sfx.tap()
    const a = {
      level: it.level, skill: it.skill, type: it.type, correct,
      prompt: promptText(it), right: it.options[it.answer], chose: choice == null ? null : it.options[choice],
    }
    answered({ s: 'place', k: PLACE_SKILL[it.skill], v: it.type, q: a.prompt, a: a.right, o: correct ? RIGHT : a.chose == null ? DUNNO : WRONG, c: a.chose, l: it.level })
    const all = [...answers, a]
    setAnswers(all)
    if (k + 1 < stage.length) { setK(k + 1); return }
    // End of stage: decide where to go.
    const stageAnswers = all.slice(-stage.length)
    const c = stageAnswers.filter(x => x.correct).length
    const nl = nextLevel(level, c, stage.length, visited)
    if (nl != null) {
      setLevel(nl); setVisited(v => [...v, nl]); setStage(buildStage(bank, nl)); setK(0); setStageNo(n => n + 1)
    } else {
      const r = { ...summarize(all), answers: all, date: Date.now() }
      setResult(r)
      sfx.complete(); confetti([track.color, '#f5c542', '#ffffff'])
    }
  }

  const keyRef = useRef()
  keyRef.current = e => {
    if (e.key === 'Escape') return onQuit()
    if (result) { if (e.key === 'Enter') onDone(result); return }
    if (/^[1-4]$/.test(e.key)) setSel(+e.key - 1)
    if (e.key === 'Enter' && sel != null) submit(sel)
  }
  useEffect(() => {
    const h = e => keyRef.current(e)
    window.addEventListener('keydown', h)
    return () => window.removeEventListener('keydown', h)
  }, [])

  const style = { '--accent': track.color }

  if (result) {
    return (
      <div className="lesson done" style={style}>
        <div className="done-card pl-done">
          <div className="eyebrow">Placement · {track.title}</div>
          <div className="pl-big">{result.label}</div>
          <p className="muted">{result.note}</p>
          <div className="pl-scale">
            {[1, 2, 3, 4, 5, 6].map(n => <span key={n}>{n}</span>)}
            <i style={{ left: `${Math.max(0, Math.min(1, (result.score - 1) / 5)) * 100}%` }}><b>{result.score}</b></i>
          </div>
          <div className="pl-skill-grid">
            {SKILLS.map(([key, name]) => {
              const b = result.bySkill[key]
              return <div key={key}><span>{name}</span><b>{b ? `${b.c}/${b.t}` : '—'}</b></div>
            })}
          </div>
          <button className="btn primary wide" onClick={() => onDone(result)}>Save result</button>
        </div>
      </div>
    )
  }

  const answeredTotal = answers.length
  return (
    <div className="lesson placement-test" style={style}>
      <header className="lesson-top">
        <button className="icon-btn" onClick={onQuit} title="Quit (Esc)" aria-label="Quit">✕</button>
        <div className="bar"><div style={{ width: `${((k) / stage.length) * 100}%` }}><span className="bar-shine" /></div></div>
        <div className="stage-tag">Section {stageNo}</div>
      </header>
      <div className="lesson-title">{track.title} placement · question {answeredTotal + 1}</div>

      <main className="lesson-body" key={it.id + stageNo}>
        <div className="exercise">
          <h3>{TYPE_PROMPT[it.type]}</h3>
          {it.type === 'meaning' && <div className="pl-word">{it.zh}</div>}
          {it.type === 'reverse' && <div className="prompt-en">“{it.en}”</div>}
          {it.type === 'listen' && (
            <div className="listen">
              <button className="speaker" onClick={() => speak(it.audio)} title="Play"><span>🔊</span></button>
              <button className="speaker small" onClick={() => speak(it.audio, 0.6)} title="Play slowly">🐢</button>
            </div>
          )}
          {it.type === 'reading' && (
            <div className="pl-passage">
              <p className="zh-text">{it.zh}</p>
              <b>{it.q}</b>
            </div>
          )}
          {it.type === 'cloze' && (
            <div className="pl-passage">
              <p className="zh-text">{it.zh.split('＿＿').map((part, n, arr) => (
                <span key={n}>{part}{n < arr.length - 1 && <span className="blank">{sel != null ? it.options[sel] : '　　'}</span>}</span>
              ))}</p>
              <span className="muted">{it.en}</span>
            </div>
          )}
          <div className={`options ${it.type === 'reverse' || it.type === 'cloze' ? 'grid' : 'list'}`}>
            {it.options.map((o, idx) => (
              <button key={idx} className={`option ${sel === idx ? 'selected' : ''}`} style={{ animationDelay: `${idx * 40}ms` }}
                onClick={() => { setSel(idx); sfx.tap() }}>
                <span className="num">{idx + 1}</span>
                <span className={it.type === 'reverse' || it.type === 'cloze' ? 'opt-zh' : ''}>{o}</span>
              </button>
            ))}
          </div>
        </div>
      </main>

      <footer className="lesson-foot">
        <div className="foot-inner">
          <div className="feedback"><button className="btn soft" onClick={() => submit(null)}>I don't know</button></div>
          <button className="btn primary" disabled={sel == null} onClick={() => submit(sel)}>Next</button>
        </div>
      </footer>
    </div>
  )
}
