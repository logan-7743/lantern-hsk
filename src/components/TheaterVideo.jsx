// Pre-rendered video of a Theater episode or of an episode of the series (src/data/series.js): a plain HTML5 <video> with
// SmartSubs underneath, driven by video.currentTime, and an optional dictation mode. Lazy-loaded by Theater.jsx.
// Props: ep, state, onQuit(), onQuestions(), onFallback() (open the 2D version), onAddReview(token, line),
//        onAnswer(word, ok, meta) for dictated words, next + onNext(ep) (the episode after this one)
import { useCallback, useEffect, useRef, useState } from 'react'
import './theater-video.css'
import { TRACK_BY_ID } from '../data/index'
import { startOf, stopAt } from '../lib/dictation'
import { useKeyboardSpace } from '../lib/keyboard'
import { stop as stopSpeech } from '../lib/speech'
import SmartSubs, { cueAt, useSubsPrefs } from './SmartSubs'
import { DictationBar, DictationPanel, useDictation } from './TheaterDictation'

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
      if (opts.current.autoPause && !v.paused) {
        const a = armed.current
        if (a >= 0 && t >= stopAt(cues, a)) { armed.current = -1; if (t < stopAt(cues, a) + 0.5) v.pause() }
        else if (k >= 0 && t < stopAt(cues, k)) armed.current = k
      } else if (!opts.current.autoPause) armed.current = -1
      raf = requestAnimationFrame(tick)
    }
    raf = requestAnimationFrame(tick)
    return () => cancelAnimationFrame(raf)
  }, [videoRef, cues])
  const jump = useCallback(k => {
    const v = videoRef.current
    if (!v || !cues?.[k]) return
    armed.current = k
    v.currentTime = startOf(cues, k)
    v.play().catch(() => {})
  }, [videoRef, cues])
  const pause = useCallback(() => videoRef.current?.pause(), [videoRef])
  return { active, jump, pause }
}

const pickSrc = cfg => {
  // phones get 720p (smaller download); larger screens 1080p
  const side = typeof window !== 'undefined' ? Math.min(window.screen?.width || 0, window.screen?.height || 0) : 0
  const big = side >= 600 && side * (window.devicePixelRatio || 1) >= 1000
  const slow = typeof navigator !== 'undefined' && (navigator.connection?.saveData || /2g|3g/.test(navigator.connection?.effectiveType || ''))
  return big && !slow ? cfg.src1080 : cfg.src720
}

export default function TheaterVideo({ ep, state, onQuit, onQuestions, onFallback, onAddReview, onAnswer, next, onNext }) {
  const cfg = ep.video || VIDEO_EPISODES[ep.id]
  const video = useRef(null)
  const [cues, setCues] = useState(null)
  const [phase, setPhase] = useState('intro') // intro | play | end
  const [playing, setPlaying] = useState(false)
  const [err, setErr] = useState(null)
  const [prefs, setPrefs] = useSubsPrefs()
  const [src] = useState(() => cfg.src || pickSrc(cfg))
  const d = useDictation(video, cues, { level: ep.level, onAnswer })
  const { active: at, jump, pause } = useVideoCues(video, cues, { autoPause: prefs.autoPause && !d.on })
  const active = d.waiting ? d.line : at // the line being asked stays the current one, even if the pause came a frame late
  useKeyboardSpace(d.waiting)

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
    const fail = () => setErr(navigator.onLine === false ? 'offline' : v.currentTime > 0 ? 'broken' : 'missing')
    v.addEventListener('play', on); v.addEventListener('pause', on); v.addEventListener('ended', end); v.addEventListener('error', fail)
    return () => { v.removeEventListener('play', on); v.removeEventListener('pause', on); v.removeEventListener('ended', end); v.removeEventListener('error', fail) }
  }, [])

  const start = () => {
    const v = video.current
    if (!v) return
    if (phase === 'end') { d.restart(); v.currentTime = 0 }
    setPhase('play')
    v.play().catch(() => {})
  }
  const toggle = () => {
    const v = video.current
    if (!v) return
    if (phase !== 'play') return start()
    if (d.phase === 'result' && d.on) return d.next()
    if (d.waiting && v.paused) return d.replay(false)
    v.paused ? v.play().catch(() => {}) : v.pause()
  }
  const go = k => { if (!cues?.length) return; setPhase('play'); (d.on ? d.jump : jump)(Math.max(0, Math.min(cues.length - 1, k))) }
  const again = () => (d.waiting ? d.replay(false) : go(Math.max(0, active)))
  const retry = () => { const v = video.current, t = v.currentTime; setErr(null); v.load(); v.currentTime = t; if (phase === 'play') v.play().catch(() => {}) }
  // Dictation takes over the pausing, so switching it off later leaves nothing that stops the video.
  const dictation = { ...d, toggle: () => { if (!d.on) setPrefs({ autoPause: false }); d.toggle() } }

  const keys = useRef(); keys.current = { toggle, go, again, active, onQuit }
  useEffect(() => {
    const h = e => {
      const K = keys.current
      if (e.target.closest?.('input, textarea, select')) return
      if (e.key === 'Escape') return K.onQuit()
      if (e.key === ' ') { e.preventDefault(); K.toggle() }
      else if (e.key === 'ArrowRight') K.go(K.active + 1)
      else if (e.key === 'ArrowLeft') K.go(Math.max(0, K.active - 1))
      else if (e.key === 'r' || e.key === 'R') K.again()
    }
    window.addEventListener('keydown', h)
    return () => window.removeEventListener('keydown', h)
  }, [])

  return (
    <div className="thv" style={{ '--accent': TRACK_BY_ID[ep.track]?.color }}>
      <header className="thv-top">
        <button className="icon-btn thv-icon" onClick={onQuit} title="Back to episodes (Esc)">✕</button>
        <div className="thv-title"><span className="thv-zh">{ep.zh}</span><span className="thv-sub">{ep.series ? `Episode ${ep.n}: ` : ''}{ep.title} · {cfg.label || 'Anime'}</span></div>
      </header>

      <div className="thv-stage">
        <video ref={video} className={`thv-video ${d.on && d.phase === 'answer' && !playing ? 'wait' : ''}`} src={src} poster={cfg.poster} playsInline preload="metadata"
          onClick={toggle} controls={phase === 'play' && !d.waiting} controlsList={`nodownload noplaybackrate ${d.on ? 'nofullscreen' : ''}`} disablePictureInPicture />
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
              {d.score.lines > 0 && <span className="thv-score">Dictation: <b>{d.score.pct}%</b> of the characters caught in {d.score.lines} line{d.score.lines > 1 ? 's' : ''}</span>}
              <div className="thv-btns">
                <button className="btn soft" onClick={start}>↻ Watch again</button>
                {!ep.series ? <button className="btn primary" onClick={onQuestions}>Questions →</button>
                  : next ? <button className="btn primary" onClick={() => onNext(next)}>Episode {next.n} →</button>
                  : <button className="btn primary" onClick={onQuit}>All episodes</button>}
              </div>
            </div>
          </div>
        )}
        {err && (
          <div className="thv-over">
            <div className="thv-card" role="alert">
              <b>{err === 'offline' ? 'You’re offline' : err === 'broken' ? 'The video stopped loading' : 'This video isn’t available here'}</b>
              <span className="thv-sub">{err === 'missing' ? 'The video files are too large for the public code, so only the hosted app has them.' : 'Check the connection, then try again.'}</span>
              <div className="thv-btns">
                {err !== 'missing' && <button className="btn primary" onClick={retry}>Try again</button>}
                {ep.series ? <button className="btn soft" onClick={onQuit}>Back to Theater</button> : <button className="btn primary" onClick={onFallback}>Watch the 2D episode</button>}
              </div>
            </div>
          </div>
        )}
      </div>

      <DictationBar d={dictation} disabled={!cues?.length || !!err} />
      <DictationPanel d={d} />

      <SmartSubs className="thv-subs" dark hidden={d.hidden} noLine={d.on && d.phase === 'answer'} cues={cues || []} active={phase === 'intro' ? -1 : active} speakers
        onJump={go} onWordTap={pause} prefs={prefs} setPrefs={setPrefs} state={state} onAddReview={onAddReview}
        empty={phase === 'intro' ? 'Subtitles appear here · tap any word for its meaning' : phase === 'end' ? 'End of episode' : '…'} />

      <div className="thv-controls">
        <button className="thv-btn" onClick={() => go(active - 1)} disabled={!cues?.length || active <= 0} title="Previous line (←)">⏮</button>
        <button className="thv-btn thv-main" onClick={toggle} title="Play / pause (Space)">{playing ? '❚❚' : '▶'}</button>
        <button className="thv-btn" onClick={() => go(active + 1)} disabled={!cues?.length || active >= cues.length - 1} title="Next line (→)">⏭</button>
        <button className="thv-btn" onClick={again} disabled={active < 0} title="Replay line (R)">↻</button>
        <span className="thv-count">{active >= 0 ? active + 1 : 0} / {cues?.length || 0}</span>
        {phase === 'play' && !ep.series && <button className="thv-chip" onClick={() => { pause(); onQuestions() }}>Questions →</button>}
      </div>
      <p className="thv-hint">Tap any word for its meaning · Space play/pause · ← → lines · {ep.series ? <a className="thv-link" href={ep.captioned}>Captions in the picture</a> : <button className="thv-link" onClick={onFallback}>2D version</button>}</p>
    </div>
  )
}
