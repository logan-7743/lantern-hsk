// The "watch" step of a unit (Learn path): one scene of the series, cut out of its episode by cue numbers (data/scenes.js),
// with the subtitles underneath, then a quiz: first how to say the unit's words that were in it, then what happened.
// Props: scene, state, onQuit(), onDone(xp, accuracy), onAnswer(word, ok, meta), onAddReview(token, line)
import { useEffect, useMemo, useRef, useState } from 'react'
import './theater-video.css'
import { SERIES, SERIES_TITLE } from '../data/series'
import { TRACK_BY_ID, WORD_BY_ID } from '../data/index'
import { warmUps } from '../lib/stations'
import { stop as stopSpeech } from '../lib/speech'
import SmartSubs, { useSubsPrefs } from './SmartSubs'
import { useVideoCues } from './TheaterVideo'
import { Quiz } from './Theater'

export default function SceneWatch({ scene, state, onQuit, onDone, onAnswer, onAddReview }) {
  const ep = SERIES.find(e => e.n === scene.ep)
  const video = useRef(null)
  const [cues, setCues] = useState(null) // the scene's lines only
  const [phase, setPhase] = useState('intro') // intro | play | end | quiz
  const [playing, setPlaying] = useState(false)
  const [err, setErr] = useState(false)
  const [prefs, setPrefs] = useSubsPrefs()
  const { active, jump, pause } = useVideoCues(video, cues, { autoPause: prefs.autoPause })
  const from = cues?.[0] ? Math.max(0, cues[0].start - 0.3) : 0, to = cues?.length ? cues[cues.length - 1].end + 0.4 : 0
  const quiz = useMemo(() => ({
    ...ep, scene: true, zh: scene.zh, title: scene.title, track: scene.track, level: 4,
    vocab: (scene.words || []).map(h => WORD_BY_ID[h]).filter(Boolean).map(w => [w.h, w.p, w.e]),
    questions: [...warmUps(scene), ...scene.questions],
  }), [scene.id])

  useEffect(() => {
    stopSpeech()
    let live = true
    fetch(ep.video.subs).then(r => (r.ok ? r.json() : null)).then(d => { if (live) setCues((d?.cues || []).filter(c => c.i >= scene.from && c.i <= scene.to)) }).catch(() => live && setCues([]))
    return () => { live = false }
  }, [scene.id])
  // The scene ends where its last line does, not where the episode does.
  useEffect(() => {
    const v = video.current
    if (!v || !to) return
    const on = () => setPlaying(!v.paused)
    const tick = () => { if (v.currentTime >= to) { v.pause(); setPhase(p => (p === 'play' ? 'end' : p)) } }
    const fail = () => setErr(true)
    v.addEventListener('play', on); v.addEventListener('pause', on); v.addEventListener('timeupdate', tick); v.addEventListener('ended', tick); v.addEventListener('error', fail)
    return () => { v.removeEventListener('play', on); v.removeEventListener('pause', on); v.removeEventListener('timeupdate', tick); v.removeEventListener('ended', tick); v.removeEventListener('error', fail) }
  }, [to])

  const start = () => { const v = video.current; if (!v || !cues?.length) return; v.currentTime = from; setPhase('play'); v.play().catch(() => {}) }
  const toggle = () => { const v = video.current; if (!v) return; if (phase !== 'play') return start(); v.paused ? v.play().catch(() => {}) : v.pause() }
  const go = k => { if (!cues?.length) return; setPhase('play'); jump(Math.max(0, Math.min(cues.length - 1, k))) }
  const keys = useRef(); keys.current = { toggle, go, active, onQuit, phase }
  useEffect(() => {
    const h = e => {
      const K = keys.current
      if (K.phase === 'quiz' || e.target.closest?.('input, textarea, select')) return
      if (e.key === 'Escape') return K.onQuit()
      if (e.key === ' ') { e.preventDefault(); K.toggle() }
      else if (e.key === 'ArrowRight') K.go(K.active + 1)
      else if (e.key === 'ArrowLeft') K.go(Math.max(0, K.active - 1))
    }
    window.addEventListener('keydown', h)
    return () => window.removeEventListener('keydown', h)
  }, [])

  const secs = Math.round(to - from), asking = phase === 'quiz'
  // The player stays in the page under the quiz, so "Watch again" finds the same video.
  return (<>
    {asking && <Quiz ep={quiz} onFinish={onDone} onRewatch={() => setPhase('intro')} onQuit={onQuit} onWord={(h, ok) => onAnswer?.(h, ok, { skill: 'recog' })} />}
    <div className="thv" style={{ '--accent': TRACK_BY_ID[scene.track]?.color, display: asking ? 'none' : undefined }}>
      <header className="thv-top">
        <button className="icon-btn thv-icon" onClick={onQuit} title="Back (Esc)" aria-label="Back">✕</button>
        <div className="thv-title"><span className="thv-zh">{scene.zh}</span><span className="thv-sub">{scene.title} · {SERIES_TITLE.zh} Episode {ep.n}</span></div>
      </header>
      <div className="thv-stage">
        <video ref={video} className="thv-video" src={ep.video.src} poster={ep.video.poster} playsInline preload="metadata" onClick={toggle} disablePictureInPicture />
        {phase === 'intro' && !err && (
          <div className="thv-over">
            <button className="thv-card" onClick={start} disabled={!cues?.length}>
              <span className="thv-card-zh">{scene.zh}</span>
              <span className="thv-card-en">{scene.title}</span>
              <span className="thv-sub">{cues ? `${secs < 60 ? `${secs} seconds` : `${Math.round(secs / 6) / 10} minutes`} · then ${quiz.questions.length} questions` : 'Loading…'}</span>
              <span className="thv-play">▶ Play the scene</span>
            </button>
          </div>
        )}
        {phase === 'end' && (
          <div className="thv-over">
            <div className="thv-card">
              <span className="thv-seal">完</span>
              <span className="thv-card-en">End of the scene</span>
              <div className="thv-btns">
                <button className="btn soft" onClick={start}>↻ Watch again</button>
                <button className="btn primary" onClick={() => setPhase('quiz')}>Questions →</button>
              </div>
            </div>
          </div>
        )}
        {err && (
          <div className="thv-over">
            <div className="thv-card" role="alert">
              <b>{navigator.onLine === false ? 'You’re offline' : 'This video isn’t available here'}</b>
              <span className="thv-sub">The video files are too large for the public code, so only the hosted app has them.</span>
              <div className="thv-btns"><button className="btn primary" onClick={onQuit}>Back</button></div>
            </div>
          </div>
        )}
      </div>
      <SmartSubs className="thv-subs" dark cues={cues || []} active={phase === 'intro' ? -1 : active} speakers
        onJump={go} onWordTap={pause} prefs={prefs} setPrefs={setPrefs} state={state} onAddReview={onAddReview}
        empty={phase === 'intro' ? 'Subtitles appear here · tap any word for its meaning' : phase === 'end' ? 'End of the scene' : '…'} />
      <div className="thv-controls">
        <button className="thv-btn" onClick={() => go(active - 1)} disabled={!cues?.length || active <= 0} title="Previous line (←)">⏮</button>
        <button className="thv-btn thv-main" onClick={toggle} title="Play / pause (Space)">{playing ? '❚❚' : '▶'}</button>
        <button className="thv-btn" onClick={() => go(active + 1)} disabled={!cues?.length || active >= cues.length - 1} title="Next line (→)">⏭</button>
        <span className="thv-count">{active >= 0 ? active + 1 : 0} / {cues?.length || 0}</span>
        {phase === 'play' && <button className="thv-chip" onClick={() => { pause(); setPhase('quiz') }}>Questions →</button>}
      </div>
      <p className="thv-hint">Tap any word for its meaning · Space play/pause · ← → lines</p>
    </div>
  </>)
}
