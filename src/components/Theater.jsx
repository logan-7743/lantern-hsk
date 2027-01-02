// Theater: short animated episodes (SVG art in TheaterArt.jsx) driven by a timeline synced to the voice lines.
// Theater({ state, onExit, onDone, onAddReview }): onDone(xp, { id, accuracy }) after an episode's questions are finished;
// onAddReview(token, line) from the smart subtitles' word popover.
// Episodes listed in HAS_3D also get a "· 3D" card: a real-time three.js version (src/components/theater3d/),
// lazy-loaded so neither it nor three.js is in the main bundle.
import { BackGuard } from '../lib/nav'
import { Suspense, lazy, useEffect, useMemo, useRef, useState } from 'react'
import { loadScreen } from '../lib/load'
import './theater.css'
import { EPISODES } from '../data/episodes'
import { SERIES, SERIES_TITLE } from '../data/series'
import { WORD_BY_ID, TRACK_BY_ID } from '../data/index'
import { speak, speakAsync, stop } from '../lib/speech'
import { sfx } from '../lib/sfx'
import { confetti } from '../lib/confetti'
import { DUNNO, RIGHT, WRONG, answered } from '../lib/answers'
import { Stage, worldAt, camFor, walkDur } from './TheaterArt'
import SmartSubs, { useSubs, useSubsPrefs } from './SmartSubs'

const wait = ms => new Promise(r => setTimeout(r, ms))
const SPEEDS = [0.75, 0.9, 1, 1.2]
const Theater3D = lazy(() => loadScreen(() => import('./theater3d/Theater3D')))
const HAS_3D = new Set(['ep-parcel'])
// Pre-rendered anime (Blender) versions: a plain <video> + SmartSubs (src/components/TheaterVideo.jsx).
const TheaterVideo = lazy(() => loadScreen(() => import('./TheaterVideo')))
// Illustrated edition: AI-painted stills animated in code (parallax, puppet lip-sync). Only list episodes that have a file.
const HAS_ANIME = {
  'ep-parcel': { poster: '/theater-video/parcel-illustrated-poster.jpg', mb: 16, label: 'Illustrated', blurb: 'Illustrated anime edition: hand-painted scenes brought to life with lip-sync, rain and city lights.' },
}

function useReducedMotion() {
  const q = typeof window !== 'undefined' && window.matchMedia ? window.matchMedia('(prefers-reduced-motion: reduce)') : null
  const [r, setR] = useState(() => !!q?.matches)
  useEffect(() => {
    if (!q) return
    const h = e => setR(e.matches)
    q.addEventListener?.('change', h)
    return () => q.removeEventListener?.('change', h)
  }, [])
  return r
}

const flatten = ep => ep.scenes.flatMap((sc, si) => sc.beats.map((b, bi) => ({ ...b, si, bi })))
const estSeconds = ep => Math.round(flatten(ep).reduce((a, b) => a + [...b.zh].length * 0.28 + 1.4, 0))

// Fallback when public/subs/<episode>.json (built by scripts/build-subs.mjs) can't be loaded: longest-match
// segmentation against the episode vocab first, then course words, at runtime.
function segmenter(ep) {
  const dict = {}
  for (const [h, p, e] of ep.vocab || []) dict[h] = { h, p, e }
  return text => {
    const out = []
    let i = 0
    while (i < text.length) {
      let hit = null
      for (let len = 5; len >= 1; len--) {
        const w = text.slice(i, i + len)
        if (dict[w] || WORD_BY_ID[w]) { hit = dict[w] || WORD_BY_ID[w]; break }
      }
      if (hit) { out.push({ w: hit }); i += hit.h.length }
      else { out.push({ t: text[i] }); i++ }
    }
    return out
  }
}
const fallbackCues = (ep, castBy) => {
  const segment = segmenter(ep)
  return flatten(ep).map((b, i) => ({ i, s: castBy[b.s]?.name, zh: b.zh, py: b.py, en: b.en,
    tokens: segment(b.zh).map(x => (x.w ? { t: x.w.h, p: x.w.p, e: x.w.e, hsk: x.w.level } : { t: x.t })) }))
}

export default function Theater({ state, onExit, onDone, onAnswer, onAddReview }) {
  const [ep, setEp] = useState(null)
  const [mode, setMode] = useState('2d') // 2d | 3d | anime | quiz (questions after the 3D / anime version)
  const [quizFrom, setQuizFrom] = useState('3d')
  const reduced = useReducedMotion()
  const open = (e, m) => { setMode(m); setEp(e) }
  const finish = (xp, accuracy) => { setEp(null); onDone?.(xp, { id: ep.id, accuracy }) }
  const guard = <BackGuard onBack={() => setEp(null)} />
  if (ep && mode === '3d') return (
    <>{guard}<Suspense fallback={<div className="th3d-boot"><span>{ep.zh}</span></div>}>
      <Theater3D key={ep.id} ep={ep} state={state} onAddReview={onAddReview}
        onQuit={() => setEp(null)} onQuestions={() => { setQuizFrom('3d'); setMode('quiz') }} onFallback={() => setMode('2d')} />
    </Suspense></>
  )
  if (ep && mode === 'anime') return (
    <>{guard}<Suspense fallback={<div className="th3d-boot"><span>{ep.zh}</span></div>}>
      <TheaterVideo key={ep.id} ep={ep} state={state} onAnswer={onAnswer} onAddReview={onAddReview}
        next={ep.series && SERIES[SERIES.indexOf(ep) + 1]} onNext={setEp} onQuit={() => setEp(null)} onQuestions={() => { setQuizFrom('anime'); setMode('quiz') }} onFallback={() => setMode('2d')} />
    </Suspense></>
  )
  if (ep && mode === 'quiz') return <>{guard}<Quiz ep={ep} onFinish={finish} onRewatch={() => setMode(quizFrom)} onQuit={() => setEp(null)} /></>
  if (ep) return (
    <>{guard}<Player key={ep.id} ep={ep} state={state} reduced={reduced} onAddReview={onAddReview}
      onQuit={() => setEp(null)}
      onFinish={finish} /></>
  )
  const cards = EPISODES.flatMap(e => [[e, '2d'], ...(HAS_3D.has(e.id) ? [[e, '3d']] : []), ...(HAS_ANIME[e.id] ? [[e, 'anime']] : [])])
  return (
    <div className="th page">
      <div className="page-head th-head">
        {onExit && <button className="icon-btn" onClick={onExit} title="Back">←</button>}
        <div>
          <h1>Theater <span className="th-head-zh">剧场</span></h1>
          <p className="muted">Short animated episodes with voices, subtitles and tap-to-gloss. Watch, then answer a few questions.</p>
        </div>
      </div>
      <h2 className="th-series-h">{SERIES_TITLE.zh} <span className="muted small">{SERIES_TITLE.en} · the series</span></h2>
      <div className="th-grid th-series">
        {SERIES.map(x => (
          <button key={x.id} className="th-card th-card-anime" onClick={() => open(x, 'anime')}>
            <div className="th-poster">
              <img className="th-poster-img" src={x.video.poster} alt="" loading="lazy" />
              <span className="th-poster-play">▶</span>
              <span className="th-poster-3d">{x.rating}</span>
            </div>
            <div className="th-card-meta">
              <span className="th-card-zh">第{x.n}集《{x.zh}》</span>
              <b>Episode {x.n}: {x.title}</b>
              <span className="muted small">{x.len} · Tap any word · Dictation</span>
            </div>
          </button>
        ))}
      </div>
      <h2 className="th-series-h">Short episodes <span className="muted small">with questions</span></h2>
      <div className="th-grid">
        {cards.map(([e, m], k) => {
          const track = TRACK_BY_ID[e.track]
          const w = worldAt(e, 0, 0)
          const done = state?.theater?.[e.id]
          const is3d = m === '3d'
          const anime = m === 'anime' && HAS_ANIME[e.id]
          return (
            <button key={`${e.id}-${m}`} className={`th-card ${is3d ? 'th-card-3d' : ''} ${anime ? 'th-card-anime' : ''}`} style={{ '--accent': track?.color, animationDelay: `${k * 60}ms` }} onClick={() => open(e, m)}>
              <div className="th-poster">
                {anime ? <img className="th-poster-img" src={anime.poster} alt="" loading="lazy" /> : <Stage ep={e} world={w} cam={{ x: 800, z: 1 }} reduced />}
                <span className="th-poster-play">▶</span>
                {is3d && <span className="th-poster-3d">3D</span>}
                {anime && <span className="th-poster-3d">{(anime.label || 'Anime').toUpperCase()}</span>}
                {done && <span className="th-poster-done">✓ Watched</span>}
              </div>
              <div className="th-card-meta">
                <span className="th-card-zh">{e.zh}</span>
                <b>{e.title}{is3d ? ' · 3D' : anime ? ` · ${anime.label || 'Anime'}` : ''}</b>
                <span className="muted small">{is3d ? 'Real-time 3D: lip-synced characters, cinematic cameras, expressive voices.' : anime ? (anime.blurb || 'Anime-style film rendered in Blender: toon shading, lip-sync, rain and city lights.') : e.blurb}</span>
                <span className="muted small"><span className={`level l${e.level}`}>HSK {e.level}</span> · {track?.title} · {flatten(e).length} lines · ~{Math.ceil(estSeconds(e) / 10) * 10}s{is3d ? ' · ~16 MB' : anime?.mb ? ` · ~${anime.mb} MB` : ''}</span>
              </div>
            </button>
          )
        })}
      </div>
    </div>
  )
}

function Player({ ep, state, reduced, onQuit, onFinish, onAddReview }) {
  const beats = useMemo(() => flatten(ep), [ep])
  const castBy = useMemo(() => Object.fromEntries(ep.cast.map(c => [c.id, c])), [ep])
  const { cues } = useSubs(ep.id, () => fallbackCues(ep, castBy))
  const base = state?.settings?.rate || 1
  const [speed, setSpeed] = useState(SPEEDS.includes(base) ? base : 1)
  const [i, setI] = useState(0)
  const [phase, setPhase] = useState('intro') // intro | play | end | quiz | result
  const [playing, setPlaying] = useState(false)
  const [talking, setTalking] = useState(false)
  const [live, setLive] = useState(false)     // the current beat's actions are showing
  const [exitOv, setExitOv] = useState(null)  // { castId: x } walk-offs after a line
  const [curtain, setCurtain] = useState(false)
  const [prefs, setPrefs] = useSubsPrefs()
  const run = useRef(0)
  const shown = useRef(0)
  const held = useRef(-1) // line that just finished on its own (auto-pause / single line): ▶ continues after it
  const speedRef = useRef(speed); speedRef.current = speed
  const autoPause = useRef(prefs.autoPause); autoPause.current = prefs.autoPause

  const beat = beats[i]
  const world = useMemo(() => {
    const w = worldAt(ep, beat.si, phase === 'intro' ? -1 : beat.bi)
    if (exitOv) for (const [id, x] of Object.entries(exitOv)) if (w.cast[id]) w.cast[id] = { ...w.cast[id], x }
    return w
  }, [ep, i, phase, exitOv])
  const cam = phase === 'intro' ? { x: 800, z: 1 } : camFor(beat, world, beat.bi === 0, reduced)
  const actions = live ? { ...(beat.react || {}), ...(beat.action ? { [beat.s]: beat.action } : {}) } : {}

  // ms to let characters walk into place / doors open before the line starts.
  function settleMs(k) {
    const b = beats[k]
    const prev = worldAt(ep, b.si, b.bi - 1), now = worldAt(ep, b.si, b.bi)
    let ms = 0
    for (const [id, p] of Object.entries(now.cast)) {
      const dx = p.x - (prev.cast[id]?.x ?? p.x)
      if (dx) ms = Math.max(ms, walkDur(dx) * 1000 * 0.9)
    }
    if (b.env) ms = Math.max(ms, 600)
    return ms
  }

  async function playFrom(idx, once = false) {
    const token = ++run.current
    const alive = () => run.current === token
    stop()
    held.current = -1
    setPhase('play'); setPlaying(!once)
    for (let k = idx; k < beats.length; k++) {
      const b = beats[k]
      const cut = beats[shown.current].si !== b.si
      setTalking(false); setLive(false); setExitOv(null)
      if (cut && !reduced) { setCurtain(true); await wait(520); if (!alive()) return }
      shown.current = k; setI(k)
      if (cut) { await wait(50); setCurtain(false) }
      await wait(Math.max(cut ? 650 : 320, reduced ? 0 : settleMs(k)))
      if (!alive()) return
      setLive(true); setTalking(true)
      await speakAsync(b.zh, (0.9 * speedRef.current) / base, castBy[b.s]?.role || 'default')
      if (!alive()) return
      setTalking(false)
      if (!once && autoPause.current && k === beats.length - 1) break // last line: straight to the end card
      if (once || autoPause.current) { setPlaying(false); held.current = k; return }
      if (b.exit && k < beats.length - 1) { setExitOv(b.exit); await wait(reduced ? 300 : 1500); if (!alive()) return }
      await wait(650 / speedRef.current)
      if (!alive()) return
    }
    setPlaying(false); setPhase('end'); sfx.complete()
  }
  function pause() { run.current++; stop(); setPlaying(false); setTalking(false) }
  function toggle() {
    if (phase === 'intro' || phase === 'end') return playFrom(phase === 'end' ? 0 : i)
    playing ? pause() : playFrom(held.current === i && i < beats.length - 1 ? i + 1 : i)
  }
  function go(k) {
    k = Math.max(0, Math.min(beats.length - 1, k))
    playFrom(k, !playing)
  }
  const tapWord = () => pause()

  useEffect(() => () => { run.current++; stop() }, [])
  const keys = useRef(); keys.current = { toggle, go, i, phase, playing, onQuit, replay: () => playFrom(i, !playing) }
  useEffect(() => {
    const h = e => {
      const K = keys.current
      if (e.target.closest?.('input, textarea, select')) return
      if (e.key === 'Escape') return K.onQuit()
      if (K.phase === 'quiz' || K.phase === 'result') return
      if (e.key === ' ') { e.preventDefault(); K.toggle() }
      else if (e.key === 'ArrowRight') K.go(K.i + 1)
      else if (e.key === 'ArrowLeft') K.go(K.i - 1)
      else if (e.key === 'r' || e.key === 'R') K.replay()
    }
    window.addEventListener('keydown', h)
    return () => window.removeEventListener('keydown', h)
  }, [])

  if (phase === 'quiz' || phase === 'result') return <Quiz ep={ep} onFinish={onFinish} onRewatch={() => { setPhase('intro'); setI(0); shown.current = 0 }} onQuit={onQuit} />

  const showSubs = phase === 'play'
  return (
    <div className="th th-player" style={{ '--accent': TRACK_BY_ID[ep.track]?.color }}>
      <header className="th-top">
        <button className="icon-btn" onClick={onQuit} title="Back to episodes (Esc)">✕</button>
        <div className="th-top-title"><span className="th-top-zh">{ep.zh}</span><span className="muted small">{ep.title}</span></div>
      </header>

      <div className={`th-stage ${curtain ? 'curtain' : ''} ${reduced ? 'reduced' : ''}`}>
        <Stage ep={ep} world={world} cam={cam} speaker={beat.s} talking={talking} actions={actions} actKey={`${i}-${live}`} reduced={reduced} />
        <div className="th-curtain" />
        {phase === 'intro' && (
          <div className="th-card-over">
            <div className="th-title-card">
              <span className="th-title-zh">{ep.zh}</span>
              <span className="th-title-en">{ep.title}</span>
              <span className="th-title-cast">{ep.cast.map(c => c.name).join(' · ')}</span>
              <button className="btn primary" onClick={() => playFrom(0)}>▶ Play episode</button>
            </div>
          </div>
        )}
        {phase === 'end' && (
          <div className="th-card-over">
            <div className="th-title-card">
              <span className="th-end-seal">完</span>
              <span className="th-title-en">End of episode</span>
              <div className="th-end-btns">
                <button className="btn soft" onClick={() => playFrom(0)}>↻ Watch again</button>
                <button className="btn primary" onClick={() => setPhase('quiz')}>Questions →</button>
              </div>
            </div>
          </div>
        )}
      </div>

      <SmartSubs className="th-smartsubs" cues={cues} active={showSubs ? i : -1} speakers
        onJump={k => go(k)} onWordTap={tapWord} prefs={prefs} setPrefs={setPrefs}
        state={state} onAddReview={onAddReview}
        empty={phase === 'intro' ? 'Subtitles appear here · tap any word for its meaning' : phase === 'end' ? 'End of episode' : '…'} />

      <div className="th-controls">
        <div className="th-timeline" role="group" aria-label="Lines">
          {beats.map((b, k) => (
            <button key={k} className={`th-tick ${k < i ? 'done' : ''} ${k === i && phase !== 'intro' ? 'cur' : ''} ${k > 0 && beats[k - 1].si !== b.si ? 'scene' : ''}`}
              title={`${castBy[b.s]?.name}: ${b.zh}`} onClick={() => go(k)} />
          ))}
        </div>
        <div className="th-buttons">
          <button className="th-btn" onClick={() => go(i - 1)} disabled={i === 0} title="Previous line (←)">⏮</button>
          <button className="th-btn th-play" onClick={toggle} title="Play / pause (Space)">{playing ? '❚❚' : '▶'}</button>
          <button className="th-btn" onClick={() => go(i + 1)} disabled={i === beats.length - 1} title="Next line (→)">⏭</button>
          <button className="th-btn" onClick={() => playFrom(i, !playing)} title="Replay line (R)">↻</button>
          <span className="th-count muted small">{i + 1} / {beats.length}</span>
          <div className="th-speed">
            {SPEEDS.map(s => <button key={s} className={`chip small ${speed === s ? 'active' : ''}`} onClick={() => setSpeed(s)}>{s}×</button>)}
          </div>
          {phase === 'play' && <button className="btn small soft th-skip" onClick={() => { pause(); setPhase('quiz') }}>Questions →</button>}
        </div>
        <p className="muted small th-hint">Tap any word for its meaning · Space play/pause · ← → lines · R replay</p>
      </div>
    </div>
  )
}

// Also the quiz after a scene on the Learn path (components/SceneWatch.jsx): a question with `word` is a vocabulary
// warm-up, reported through onWord(word, right).
export function Quiz({ ep, onFinish, onRewatch, onQuit, onWord }) {
  const qs = ep.questions || []
  const [n, setN] = useState(0)
  const [answers, setAnswers] = useState({})
  const [done, setDone] = useState(qs.length === 0)
  const correct = qs.filter((q, k) => answers[k] === q.answer).length
  const accuracy = qs.length ? correct / qs.length : 1
  const xp = 20 + Math.round(10 * accuracy)
  const q = qs[n]
  const a = answers[n]

  function choose(k) {
    if (a != null) return
    setAnswers(x => ({ ...x, [n]: k }))
    answered({ s: 'theater', k: 'listen', q: q.q, a: q.options[q.answer], o: k === q.answer ? RIGHT : k < 0 ? DUNNO : WRONG, c: q.options[k], l: ep.level })
    if (q.word) onWord?.(q.word, k === q.answer)
    k === q.answer ? sfx.correct() : sfx.wrong()
  }
  function next() {
    if (n < qs.length - 1) return setN(n + 1)
    setDone(true); sfx.complete(); confetti()
  }

  return (
    <div className="th th-quiz" style={{ '--accent': TRACK_BY_ID[ep.track]?.color }}>
      <header className="th-top">
        <button className="icon-btn" onClick={onQuit} title="Back to episodes">✕</button>
        <div className="th-top-title"><span className="th-top-zh">{ep.zh}</span><span className="muted small">{done ? 'Results' : `Question ${n + 1} of ${qs.length}`}</span></div>
      </header>
      {!done ? (
        <div className="th-qcard" key={n}>
          <div className="eyebrow">Question {n + 1}</div>
          <h3>{q.q}</h3>
          <div className="options list">
            {q.options.map((o, k) => {
              const st = a == null ? '' : k === q.answer ? 'right' : k === a ? 'wrong' : 'dim'
              return <button key={k} className={`option ${st}`} disabled={a != null} onClick={() => choose(k)}>{o}</button>
            })}
          </div>
          {a == null && <button className="btn soft idk" onClick={() => choose(-1)}>I don’t know</button>}
          <div className="th-qfoot"><button className="btn primary" disabled={a == null} onClick={next}>{n < qs.length - 1 ? 'Next' : 'Finish'}</button></div>
        </div>
      ) : (
        <div className="th-qcard th-result">
          <div className="th-end-seal">完</div>
          <h3>{ep.scene ? 'Scene complete' : 'Episode complete'}</h3>
          <p className="muted">{qs.length ? `${correct} of ${qs.length} right · ` : ''}+{xp} XP</p>
          <div className="eyebrow">Words from this {ep.scene ? 'scene' : 'episode'}</div>
          <div className="th-vocab">
            {(ep.vocab || []).map(([h, p, e]) => (
              <button key={h} className="th-vocab-item" onClick={() => speak(h, 0.85)}><b>{h}</b><span>{p}</span><small>{e}</small></button>
            ))}
          </div>
          <div className="th-end-btns">
            <button className="btn soft" onClick={onRewatch}>↻ Watch again</button>
            <button className="btn primary" onClick={() => onFinish(xp, accuracy)}>Collect XP</button>
          </div>
        </div>
      )}
    </div>
  )
}
