// Pre-rendered anime version of a Theater episode (Blender, scripts/blender/): a plain HTML5 <video> with SmartSubs
// underneath, driven by video.currentTime. Lazy-loaded by Theater.jsx.
// Props: ep, state, onQuit(), onQuestions(), onFallback() (open the 2D version), onAddReview(token, line)
import { useCallback, useEffect, useRef, useState } from 'react'
import './theater-video.css'
import { TRACK_BY_ID } from '../data/index'
import { stop as stopSpeech } from '../lib/speech'
import SmartSubs, { cueAt, useSubsPrefs } from './SmartSubs'

export const VIDEO_EPISODES = {
  // Illustrated edition: AI-painted stills animated in code (puppet lip-sync, parallax) — built outside the repo.
  'ep-parcel': {
    src1080: '/theater-video/parcel-illustrated.mp4',
    src720: '/theater-video/parcel-illustrated-720.mp4',
    poster: '/theater-video/parcel-illustrated-poster.jpg',
    subs: '/theater-video/parcel-illustrated.subs.json',
    label: 'Illustrated',
  },
}

// Keeps a <video> in step with timed cues ({ start, end, ... }): active cue index, jump(k) seeks to a line,
// optional auto-pause at the end of each line.
export function useVideoCues(videoRef, cues, { autoPause = false } = {}) {
  const [active, setActive] = useState(-1)
  const armed = useRef(-1)
  const opts = useRef({ autoPause }); opts.current.autoPause = autoPause
  useEffect(() => {
    const v = videoRef.current
    if (!v || !cues?.length) return
    let raf = 0
    const tick = () => {
      const t = v.currentTime
      const k = cueAt(cues, t)
      setActive(a => (a === k ? a : k))
      if (opts.current.autoPause && !v.paused && k >= 0) {
        if (armed.current !== k && t < cues[k].end) armed.current = k
        if (armed.current === k && t >= cues[k].end + 0.05) { armed.current = -2; v.pause() }
      }
      raf = requestAnimationFrame(tick)
    }
    raf = requestAnimationFrame(tick)
    return () => cancelAnimationFrame(raf)
  }, [videoRef, cues])
  const jump = useCallback(k => {
    const v = videoRef.current
    if (!v || !cues?.[k]) return
    armed.current = k
    v.currentTime = Math.max(0, cues[k].start - 0.15)
    v.play().catch(() => {})
  }, [videoRef, cues])
  const pause = useCallback(() => videoRef.current?.pause(), [videoRef])
  return { active, jump, pause }
}

const pickSrc = cfg => {
  // phones get 720p (smaller download); larger screens 1080p
  const big = typeof window !== 'undefined' && Math.min(window.screen?.width || 0, window.screen?.height || 0) * (window.devicePixelRatio || 1) >= 1000
  const slow = typeof navigator !== 'undefined' && (navigator.connection?.saveData || /2g|3g/.test(navigator.connection?.effectiveType || ''))
  return big && !slow ? cfg.src1080 : cfg.src720
}

export default function TheaterVideo({ ep, state, onQuit, onQuestions, onFallback, onAddReview }) {
  const cfg = VIDEO_EPISODES[ep.id]
  const video = useRef(null)
  const [cues, setCues] = useState(null)
  const [phase, setPhase] = useState('intro') // intro | play | end
  const [playing, setPlaying] = useState(false)
  const [err, setErr] = useState(null)
  const [prefs, setPrefs] = useSubsPrefs()
  const [src] = useState(() => pickSrc(cfg))
  const { active, jump, pause } = useVideoCues(video, cues, { autoPause: prefs.autoPause })

  useEffect(() => {
    stopSpeech()
    let live = true
    fetch(cfg.subs).then(r => (r.ok ? r.json() : null)).then(d => { if (live) setCues(d?.cues || []) }).catch(() => live && setCues([]))
    return () => { live = false }
  }, [cfg.subs])

  useEffect(() => {
    const v = video.current
    if (!v) return
    const on = () => setPlaying(!v.paused)
    const end = () => { setPlaying(false); setPhase('end') }
    const fail = () => setErr('The video couldn’t load.')
    v.addEventListener('play', on); v.addEventListener('pause', on); v.addEventListener('ended', end); v.addEventListener('error', fail)
    return () => { v.removeEventListener('play', on); v.removeEventListener('pause', on); v.removeEventListener('ended', end); v.removeEventListener('error', fail) }
  }, [])

  const start = () => {
    const v = video.current
    if (!v) return
    if (phase === 'end') v.currentTime = 0
    setPhase('play')
    v.play().catch(() => {})
  }
  const toggle = () => {
    const v = video.current
    if (!v) return
    if (phase !== 'play') return start()
    v.paused ? v.play().catch(() => {}) : v.pause()
  }
  const go = k => { if (!cues?.length) return; setPhase('play'); jump(Math.max(0, Math.min(cues.length - 1, k))) }

  const keys = useRef(); keys.current = { toggle, go, active, onQuit }
  useEffect(() => {
    const h = e => {
      const K = keys.current
      if (e.target.closest?.('input, textarea, select')) return
      if (e.key === 'Escape') return K.onQuit()
      if (e.key === ' ') { e.preventDefault(); K.toggle() }
      else if (e.key === 'ArrowRight') K.go(K.active + 1)
      else if (e.key === 'ArrowLeft') K.go(Math.max(0, K.active - 1))
      else if (e.key === 'r' || e.key === 'R') K.go(Math.max(0, K.active))
    }
    window.addEventListener('keydown', h)
    return () => window.removeEventListener('keydown', h)
  }, [])

  return (
    <div className="thv" style={{ '--accent': TRACK_BY_ID[ep.track]?.color }}>
      <header className="thv-top">
        <button className="icon-btn thv-icon" onClick={onQuit} title="Back to episodes (Esc)">✕</button>
        <div className="thv-title"><span className="thv-zh">{ep.zh}</span><span className="thv-sub">{ep.title} · {cfg.label || 'Anime'}</span></div>
      </header>

      <div className="thv-stage">
        <video ref={video} className="thv-video" src={src} poster={cfg.poster} playsInline preload="metadata"
          onClick={toggle} controls={phase === 'play'} controlsList="nodownload noplaybackrate" disablePictureInPicture />
        {phase === 'intro' && !err && (
          <div className="thv-over">
            <button className="thv-card" onClick={start}>
              <span className="thv-card-zh">{ep.zh}</span>
              <span className="thv-card-en">{ep.title}</span>
              <span className="thv-play">▶ Play episode</span>
            </button>
          </div>
        )}
        {phase === 'end' && (
          <div className="thv-over">
            <div className="thv-card">
              <span className="thv-seal">完</span>
              <span className="thv-card-en">End of episode</span>
              <div className="thv-btns">
                <button className="btn soft" onClick={start}>↻ Watch again</button>
                <button className="btn primary" onClick={onQuestions}>Questions →</button>
              </div>
            </div>
          </div>
        )}
        {err && (
          <div className="thv-over">
            <div className="thv-card">
              <b>{err}</b>
              <button className="btn primary" onClick={onFallback}>Watch the 2D episode</button>
            </div>
          </div>
        )}
      </div>

      <SmartSubs className="thv-subs" dark cues={cues || []} active={phase === 'intro' ? -1 : active} speakers
        onJump={go} onWordTap={pause} prefs={prefs} setPrefs={setPrefs} state={state} onAddReview={onAddReview}
        empty={phase === 'intro' ? 'Subtitles appear here · tap any word for its meaning' : phase === 'end' ? 'End of episode' : '…'} />

      <div className="thv-controls">
        <button className="thv-btn" onClick={() => go(active - 1)} disabled={!cues?.length || active <= 0} title="Previous line (←)">⏮</button>
        <button className="thv-btn thv-main" onClick={toggle} title="Play / pause (Space)">{playing ? '❚❚' : '▶'}</button>
        <button className="thv-btn" onClick={() => go(active + 1)} disabled={!cues?.length || active >= cues.length - 1} title="Next line (→)">⏭</button>
        <button className="thv-btn" onClick={() => go(Math.max(0, active))} disabled={active < 0} title="Replay line (R)">↻</button>
        <span className="thv-count">{active >= 0 ? active + 1 : 0} / {cues?.length || 0}</span>
        {phase === 'play' && <button className="thv-chip" onClick={() => { pause(); onQuestions() }}>Questions →</button>}
      </div>
      <p className="thv-hint">Tap any word for its meaning · Space play/pause · ← → lines · <button className="thv-link" onClick={onFallback}>2D version</button></p>
    </div>
  )
}
