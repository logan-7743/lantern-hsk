// 3D version of a Theater episode: real-time WebGL (three.js + VRM avatars), Azure voices with viseme lip-sync,
// scripted cameras, and the same SmartSubs on top. Lazy-loaded by Theater.jsx, so none of this (or three.js)
// is in the main bundle.
// Props: ep, state, onQuit(), onQuestions(), onFallback() (open the 2D version), onAddReview(token, line)
import { useEffect, useMemo, useRef, useState } from 'react'
import { loadScreen } from '../../lib/load'
import './theater3d.css'
import { TRACK_BY_ID } from '../../data/index'
import { stop as stopSpeech } from '../../lib/speech'
import { sfx } from '../../lib/sfx'
import SmartSubs, { useSubs, useSubsPrefs } from '../SmartSubs'
import { LINES, SCENES } from './parcelDirection'

const wait = ms => new Promise(r => setTimeout(r, ms))
const SPEEDS = [0.75, 0.9, 1, 1.2]
const QUALITY = ['auto', 'high', 'medium', 'low']
const Q_LABEL = { auto: 'Auto', high: 'High', medium: 'Medium', low: 'Low' }
const BASE = '/theater3d/'
const CAST = [
  { id: 'xiaoyu', url: `${BASE}models/VRM1_Constraint_Twist_Sample.vrm`, height: 1.58 },
  { id: 'zhou', url: `${BASE}models/AvatarSample_C.vrm`, height: 1.74, age: {
    hair: 0, glasses: true,
    tint: [[/facebrow/, [0.5, 0.48, 0.46]], [/eyeiris/, [0.55, 0.42, 0.34]], [/tops/, [0.72, 0.84, 0.62]]],
  } },
]
const QKEY = 'lantern-3d-quality'
const flatten = ep => ep.scenes.flatMap((sc, si) => sc.beats.map((b, bi) => ({ ...b, si, bi })))

export default function Theater3D({ ep, state, onQuit, onQuestions, onFallback, onAddReview }) {
  const beats = useMemo(() => flatten(ep), [ep])
  const castBy = useMemo(() => Object.fromEntries(ep.cast.map(c => [c.id, c])), [ep])
  const { cues } = useSubs(ep.id, () => beats.map((b, i) => ({ i, s: castBy[b.s]?.name, zh: b.zh, py: b.py, en: b.en, tokens: [...b.zh].map(t => ({ t })) })))
  const [prefs, setPrefs] = useSubsPrefs()
  const [load, setLoad] = useState({ status: 'loading', p: 0 }) // loading | ready | error | nogl
  const [phase, setPhase] = useState('intro') // intro | play | end
  const [i, setI] = useState(0)
  const [playing, setPlaying] = useState(false)
  const [curtain, setCurtain] = useState(false)
  const [speed, setSpeed] = useState(1)
  const [quality, setQuality] = useState(() => { try { return localStorage.getItem(QKEY) || 'auto' } catch { return 'auto' } })
  const [stats, setStats] = useState({ fps: 0, tier: '' })
  const [showStats] = useState(() => /[?&]fps\b/.test(location.search))
  const stage = useRef(null), mount = useRef(null), eng = useRef(null), audio = useRef(null), data = useRef(null)
  const run = useRef(0), shown = useRef(-1), held = useRef(-1)
  const speedRef = useRef(speed); speedRef.current = speed
  const autoPause = useRef(prefs.autoPause); autoPause.current = prefs.autoPause

  // ---------- boot: WebGL2 check, data + engine (dynamic import keeps three.js out of the main bundle) ----------
  useEffect(() => {
    let dead = false, engine = null
    stopSpeech()
    const a = new Audio(); a.preload = 'auto'; a.preservesPitch = true; a.setAttribute('playsinline', '')
    audio.current = a
    ;(async () => {
      try {
        const mod = await loadScreen(() => import('./engine'))
        if (!mod.hasWebGL2()) return !dead && setLoad({ status: 'nogl' })
        const json = await fetch(`${BASE}${ep.id}.json`).then(r => (r.ok ? r.json() : Promise.reject(new Error('missing voice data'))))
        data.current = { lines: json.lines, speakers: beats.map(b => b.s) }
        engine = await mod.createEngine(mount.current, {
          lines: LINES, scenes: SCENES, data: data.current, cast: CAST, quality,
          onProgress: p => !dead && setLoad(l => (l.status === 'loading' ? { status: 'loading', p } : l)),
        })
        if (dead) return engine.dispose()
        eng.current = engine
        window.__th3d = engine // handy for debugging in the console
        setLoad({ status: 'ready', p: 1 })
      } catch (e) {
        console.error(e)
        if (!dead) setLoad({ status: 'error', msg: e.message })
      }
    })()
    return () => {
      dead = true; run.current++
      a.pause(); a.src = ''
      engine?.dispose(); eng.current = null
      if (window.__th3d === engine) delete window.__th3d
    }
  }, [ep.id])

  useEffect(() => { try { localStorage.setItem(QKEY, quality) } catch { /* private mode */ } eng.current?.setQuality(quality) }, [quality])
  useEffect(() => { if (audio.current) audio.current.playbackRate = speed }, [speed])
  useEffect(() => {
    if (!showStats) return
    const iv = setInterval(() => eng.current && setStats({ fps: Math.round(eng.current.fps), tier: eng.current.tier }), 500)
    return () => clearInterval(iv)
  }, [showStats])
  // tier label for Auto
  const [tierNow, setTierNow] = useState('')
  useEffect(() => {
    if (load.status !== 'ready') return
    const iv = setInterval(() => setTierNow(eng.current?.tier || ''), 1500)
    setTierNow(eng.current?.tier || '')
    return () => clearInterval(iv)
  }, [load.status])

  // ---------- playback ----------
  function clip(k) {
    const l = data.current?.lines?.[k]
    return l ? `${BASE}audio/${l.file}` : null
  }
  // iOS only lets audio start from a tap; play (muted) inside the tap once and the element stays unlocked.
  function unlock() {
    const a = audio.current
    if (!a || a.dataset.unlocked) return
    a.dataset.unlocked = '1'
    a.muted = true
    a.src = clip(0) || ''
    const probe = a.src
    // only undo the muted probe if a real line hasn't started on the element meanwhile
    a.play().then(() => { if (a.src === probe && a.muted) a.pause(); a.muted = false }).catch(() => { a.muted = false })
  }
  function playClip(k, alive) {
    return new Promise(resolve => {
      const a = audio.current, src = clip(k)
      if (!a || !src) return resolve()
      a.muted = false
      a.src = src
      a.playbackRate = speedRef.current
      a.preservesPitch = true
      const done = () => { clearInterval(iv); a.onended = null; a.onerror = null; resolve() }
      const iv = setInterval(() => { if (!alive()) done() }, 100)
      a.onended = done
      a.onerror = done
      a.play().catch(done)
    })
  }
  async function playFrom(idx, once = false) {
    const E = eng.current
    if (!E) return
    unlock()
    const token = ++run.current
    const alive = () => run.current === token
    audio.current?.pause()
    held.current = -1
    setPhase('play'); setPlaying(!once)
    let prevK = shown.current
    for (let k = idx; k < beats.length; k++) {
      const sceneCut = k === 0 || !!LINES[k].set || (prevK >= 0 && LINES.slice(Math.min(prevK, k) + 1, Math.max(prevK, k) + 1).some(l => l.set))
      const contiguous = prevK === k - 1
      if (sceneCut && contiguous && k > 0) { setCurtain(true); await wait(560); if (!alive()) return }
      else if (!contiguous && prevK >= 0) { setCurtain(true); await wait(260); if (!alive()) return }
      const settle = E.prepare(k, { contiguous })
      shown.current = k; prevK = k; setI(k)
      setCurtain(false)
      await wait(Math.max(350, settle * 1000))
      if (!alive()) return
      E.speak(k, audio.current)
      await playClip(k, alive)
      E.quiet()
      if (!alive()) return
      if (!once && autoPause.current && k === beats.length - 1) break
      if (once || autoPause.current) { setPlaying(false); held.current = k; return }
      const ex = E.exit(k)
      if (ex) { await wait(ex * 1000); if (!alive()) return }
      await wait(520 / speedRef.current)
      if (!alive()) return
    }
    setPlaying(false); setPhase('end'); E.ending(); sfx.complete()
  }
  function pause() { run.current++; audio.current?.pause(); eng.current?.quiet(); setPlaying(false) }
  function toggle() {
    if (load.status !== 'ready') return
    if (phase === 'intro' || phase === 'end') return playFrom(0)
    playing ? pause() : playFrom(held.current === i && i < beats.length - 1 ? i + 1 : i)
  }
  function go(k) {
    if (load.status !== 'ready') return
    k = Math.max(0, Math.min(beats.length - 1, k))
    playFrom(k, !playing)
  }
  const keys = useRef(); keys.current = { toggle, go, i, onQuit, replay: () => playFrom(i, !playing) }
  useEffect(() => {
    const h = e => {
      const K = keys.current
      if (e.target.closest?.('input, textarea, select')) return
      if (e.key === 'Escape') return K.onQuit()
      if (e.key === ' ') { e.preventDefault(); K.toggle() }
      else if (e.key === 'ArrowRight') K.go(K.i + 1)
      else if (e.key === 'ArrowLeft') K.go(K.i - 1)
      else if (e.key === 'r' || e.key === 'R') K.replay()
    }
    window.addEventListener('keydown', h)
    return () => window.removeEventListener('keydown', h)
  }, [])

  const cycleQuality = () => setQuality(q => QUALITY[(QUALITY.indexOf(q) + 1) % QUALITY.length])
  const qLabel = quality === 'auto' ? `Auto${tierNow ? ` · ${Q_LABEL[tierNow]}` : ''}` : Q_LABEL[quality]

  return (
    <div className="th3d" style={{ '--accent': TRACK_BY_ID[ep.track]?.color }}>
      <header className="th3d-top">
        <button className="icon-btn th3d-icon" onClick={onQuit} title="Back to episodes (Esc)">✕</button>
        <div className="th3d-title"><span className="th3d-zh">{ep.zh}</span><span className="th3d-sub">{ep.title} · 3D</span></div>
        <button className="th3d-chip" onClick={cycleQuality} title="Rendering quality (Auto adapts to your device)">◐ {qLabel}</button>
      </header>

      <div ref={stage} className={`th3d-stage ${curtain ? 'curtain' : ''}`}>
        <div ref={mount} className="th3d-mount" />
        <div className="th3d-curtain" />
        {showStats && load.status === 'ready' && <div className="th3d-stats">{stats.fps} fps · {stats.tier}</div>}
        {load.status === 'loading' && (
          <div className="th3d-over">
            <div className="th3d-load">
              <span className="th3d-load-zh">{ep.zh}</span>
              <div className="th3d-bar"><i style={{ width: `${Math.round(load.p * 100)}%` }} /></div>
              <span className="th3d-muted">Setting the stage… {Math.round(load.p * 100)}%</span>
            </div>
          </div>
        )}
        {(load.status === 'error' || load.status === 'nogl') && (
          <div className="th3d-over">
            <div className="th3d-card">
              <b>{load.status === 'nogl' ? 'This device can’t show the 3D version' : 'The 3D episode couldn’t load'}</b>
              <span className="th3d-muted">{load.status === 'nogl' ? 'It needs WebGL 2.' : load.msg}</span>
              <button className="btn primary" onClick={onFallback}>Watch the 2D episode</button>
            </div>
          </div>
        )}
        {load.status === 'ready' && phase === 'intro' && (
          <div className="th3d-over th3d-intro">
            <div className="th3d-card">
              <span className="th3d-card-zh">{ep.zh}</span>
              <span className="th3d-card-en">{ep.title}</span>
              <span className="th3d-muted th3d-cast">{ep.cast.map(c => c.name).join(' · ')}</span>
              <button className="btn primary" onClick={() => playFrom(0)}>▶ Play episode</button>
            </div>
          </div>
        )}
        {phase === 'end' && (
          <div className="th3d-over th3d-intro">
            <div className="th3d-card">
              <span className="th3d-seal">完</span>
              <span className="th3d-card-en">End of episode</span>
              <div className="th3d-btns">
                <button className="btn soft" onClick={() => playFrom(0)}>↻ Watch again</button>
                <button className="btn primary" onClick={onQuestions}>Questions →</button>
              </div>
            </div>
          </div>
        )}
      </div>

      <SmartSubs className="th3d-subs" dark cues={cues} active={phase === 'play' ? i : -1} speakers
        onJump={k => go(k)} onWordTap={pause} prefs={prefs} setPrefs={setPrefs}
        state={state} onAddReview={onAddReview}
        empty={phase === 'intro' ? 'Subtitles appear here · tap any word for its meaning' : phase === 'end' ? 'End of episode' : '…'} />

      <div className="th3d-controls">
        <div className="th3d-timeline" role="group" aria-label="Lines">
          {beats.map((b, k) => (
            <button key={k} className={`th3d-tick ${k < i ? 'done' : ''} ${k === i && phase !== 'intro' ? 'cur' : ''} ${k > 0 && beats[k - 1].si !== b.si ? 'scene' : ''}`}
              title={`${castBy[b.s]?.name}: ${b.zh}`} onClick={() => go(k)} aria-label={`Line ${k + 1}`} />
          ))}
        </div>
        <div className="th3d-buttons">
          <button className="th3d-btn" onClick={() => go(i - 1)} disabled={i === 0 || load.status !== 'ready'} title="Previous line (←)">⏮</button>
          <button className="th3d-btn th3d-play" onClick={toggle} disabled={load.status !== 'ready'} title="Play / pause (Space)">{playing ? '❚❚' : '▶'}</button>
          <button className="th3d-btn" onClick={() => go(i + 1)} disabled={i === beats.length - 1 || load.status !== 'ready'} title="Next line (→)">⏭</button>
          <button className="th3d-btn" onClick={() => playFrom(i, !playing)} disabled={load.status !== 'ready'} title="Replay line (R)">↻</button>
          <span className="th3d-count">{i + 1} / {beats.length}</span>
          <div className="th3d-speed">
            {SPEEDS.map(s => <button key={s} className={`th3d-chip small ${speed === s ? 'on' : ''}`} onClick={() => setSpeed(s)}>{s}×</button>)}
          </div>
          {phase === 'play' && <button className="th3d-chip th3d-skip" onClick={() => { pause(); onQuestions() }}>Questions →</button>}
        </div>
        <p className="th3d-hint">Tap any word for its meaning · Space play/pause · ← → lines · R replay · <button className="th3d-link" onClick={onFallback}>2D version</button></p>
      </div>
    </div>
  )
}
