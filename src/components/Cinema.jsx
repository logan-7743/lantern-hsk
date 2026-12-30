import { useBack } from '../lib/nav'
import { useCallback, useEffect, useRef, useState } from 'react'
import { TRACK_BY_ID, WORD_BY_ID } from '../data/index'
import './cinema.css'
import SmartSubs, { useSubs, useSubsPrefs, useYouTubeCues, useClockCues } from './SmartSubs'

// Cinematic full-screen player for Watch & Listen. One clip at a time, edge to edge, with an ambient glow
// sampled from the clip's own artwork, slide transitions between clips, real browser fullscreen, and UI that
// fades away while you watch. Used for both the Shorts feed and for playing any video from the grid.

const PACE = { slow: 'Slow', natural: 'Natural speed', fast: 'Fast' }
const SUBS = { zh: '中文字幕', 'zh+pinyin': '中文 + 拼音', 'zh+en': '中文 + English' }
const thumb = id => `https://i.ytimg.com/vi/${id}/hqdefault.jpg`
const embed = id => `https://www.youtube-nocookie.com/embed/${id}?rel=0&playsinline=1&modestbranding=1&autoplay=1&iv_load_policy=3&enablejsapi=1&origin=${encodeURIComponent(location.origin)}`
// Bilibili clips (platform: 'bilibili') play in Bilibili's official embed. Their artwork (i*.hdslb.com) is refused when
// a Referer is sent, so it is drawn with <img referrerPolicy="no-referrer"> rather than as a CSS background.
const isBili = it => it?.platform === 'bilibili'
const biliEmbed = bv => `https://player.bilibili.com/player.html?bvid=${bv}&page=1&autoplay=1&high_quality=1&danmaku=0`
const artOf = it => (isBili(it) ? it.thumb : thumb(it?.youtubeId))
const bgOf = it => (isBili(it) ? undefined : { backgroundImage: `url(${thumb(it?.youtubeId)})` })
const BiliArt = ({ it }) => (isBili(it) ? <img className="cine-art" src={it.thumb} alt="" referrerPolicy="no-referrer" /> : null)

// YouTube's iframe API, loaded once, lets us count time that is actually spent playing.
let ytReady
function loadYT() {
  if (window.YT?.Player) return Promise.resolve(window.YT)
  return (ytReady ||= new Promise(res => {
    const prev = window.onYouTubeIframeAPIReady
    window.onYouTubeIframeAPIReady = () => { prev?.(); res(window.YT) }
    const sc = document.createElement('script')
    sc.src = 'https://www.youtube.com/iframe_api'
    document.head.appendChild(sc)
  }))
}
// Watching earns XP: 2 per minute actually played (1 per 30 s), +5 for finishing a clip (85%+).
export const watchXp = (secs, finished) => Math.floor(secs / 30) + (finished ? 5 : 0)
const fmtSecs = s => (s < 60 ? `${s}s` : `${Math.round(s / 60)} min`)
// YouTube titles carry hashtags and channel boilerplate; keep the part a viewer would call the title.
const cleanTitle = t => (t || '').replace(/#[^\s#]+/g, '').replace(/\s*[|｜]\s*$/g, '').replace(/\s{2,}/g, ' ').trim()

export default function Cinema({ items, start = 0, autostart = false, lvlOf, label, onClose, onAward, state, onAddReview }) {
  useBack(onClose)
  const [i, setI] = useState(start)
  const [dir, setDir] = useState(1)
  const [started, setStarted] = useState(autostart)
  const [full, setFull] = useState(false)
  const [reloads, setReloads] = useState(0) // remount the YouTube frame if it gets stuck (e.g. after iPhone fullscreen)
  const [idle, setIdle] = useState(false)
  const [immersive, setImmersive] = useState(false) // CSS "fullscreen" where the Fullscreen API is missing (iPhone)
  const [, setViewport] = useState(0)
  const root = useRef(null)
  const lock = useRef(0)
  const idleTimer = useRef(null)
  const touchY = useRef(null)
  const frame = useRef(null)
  const playerRef = useRef(null) // YT.Player for the current clip (smart subtitles read its time and seek it)
  const watch = useRef({ secs: 0, finished: false }) // current clip, not yet awarded
  const [earned, setEarned] = useState(0) // XP awarded in this player session
  const [pending, setPending] = useState(0)
  const n = items.length
  const m = items[i]
  const vertical = m?.format === 'short'
  const accent = TRACK_BY_ID[m?.tracks?.[0]]?.color || '#e04f3c'

  const go = useCallback(d => {
    const now = Date.now()
    if (now - lock.current < 500) return
    lock.current = now
    setI(x => {
      const nx = Math.min(n - 1, Math.max(0, x + d))
      if (nx !== x) setDir(d)
      return nx
    })
  }, [n])

  // Real fullscreen where the browser has it for elements; iPhone Safari doesn't (only <video>, which YouTube's own
  // button uses), so fall back to an immersive layout that fills the screen with just the video and an exit button.
  const toggleFull = useCallback(() => {
    const el = root.current
    const fsEl = document.fullscreenElement || document.webkitFullscreenElement
    if (fsEl) return void (document.exitFullscreen || document.webkitExitFullscreen)?.call(document)
    const req = el && (el.requestFullscreen || el.webkitRequestFullscreen)
    const can = (document.fullscreenEnabled || document.webkitFullscreenEnabled) && req
    if (!can) return setImmersive(v => !v)
    try {
      const p = req.call(el)
      if (p?.catch) p.catch(() => setImmersive(true))
    } catch { setImmersive(true) }
  }, [])

  // Chrome fades out while the mouse is still, like a real player.
  const wake = useCallback(() => {
    setIdle(false)
    clearTimeout(idleTimer.current)
    idleTimer.current = setTimeout(() => setIdle(true), 2800)
  }, [])

  useEffect(() => {
    const onKey = e => {
      wake()
      if (e.key === 'Escape' && immersive) setImmersive(false)
      else if (e.key === 'Escape' && !document.fullscreenElement) onClose()
      else if (e.key === 'ArrowDown' || e.key === 'j') { e.preventDefault(); setStarted(true); go(1) }
      else if (e.key === 'ArrowUp' || e.key === 'k') { e.preventDefault(); go(-1) }
      else if (e.key === 'f' || e.key === 'F') toggleFull()
      else if ((e.key === 'Enter' || e.key === ' ') && !started) { e.preventDefault(); setStarted(true) }
    }
    const onFs = () => setFull(!!(document.fullscreenElement || document.webkitFullscreenElement))
    window.addEventListener('keydown', onKey)
    document.addEventListener('fullscreenchange', onFs)
    document.addEventListener('webkitfullscreenchange', onFs)
    wake()
    return () => {
      window.removeEventListener('keydown', onKey)
      document.removeEventListener('fullscreenchange', onFs)
      document.removeEventListener('webkitfullscreenchange', onFs)
      clearTimeout(idleTimer.current)
    }
  }, [go, onClose, toggleFull, wake, started, immersive])

  // Lock page scroll only while the player is mounted, and always give it back on close.
  useEffect(() => {
    const prev = document.body.style.overflow
    document.body.style.overflow = 'hidden'
    return () => { document.body.style.overflow = prev === 'hidden' ? '' : prev }
  }, [])

  // Coming back from YouTube's native fullscreen (often with a rotation): re-render so sizes recompute, show the
  // controls again and undo any scroll offset iOS left behind.
  useEffect(() => {
    const onVp = () => { setViewport(v => v + 1); wake(); if (window.scrollY) window.scrollTo(0, 0) }
    window.addEventListener('resize', onVp)
    window.addEventListener('orientationchange', onVp)
    window.visualViewport?.addEventListener('resize', onVp)
    document.addEventListener('webkitendfullscreen', onVp, true)
    return () => {
      window.removeEventListener('resize', onVp)
      window.removeEventListener('orientationchange', onVp)
      window.visualViewport?.removeEventListener('resize', onVp)
      document.removeEventListener('webkitendfullscreen', onVp, true)
    }
  }, [wake])

  // Count real playback for the current clip. XP is saved every half minute of play (so closing the tab loses
  // nothing), merged into one history entry per viewing; the toast shows the clip's total when you move on.
  useEffect(() => {
    if (!started || !m) return
    let timer, dead = false
    const clip = m
    const key = `watch:${clip.id}:${Date.now()}`
    const w = { secs: 0, finished: false, paid: 0 }
    const entry = quietToast => ({ kind: 'watch', key, quiet: quietToast, ref: clip.id, track: clip.tracks?.[0], dur: w.secs * 1000,
      label: `Watched ${fmtSecs(w.secs)}${w.finished ? ' (finished)' : ''}${isBili(clip) ? ' (timed)' : ''} · ${clip.creator}` })
    const pay = quiet => {
      const due = watchXp(w.secs, w.finished) - w.paid
      if (due > 0) { onAward?.(due, { ...entry(quiet), toastXp: watchXp(w.secs, w.finished) }); w.paid += due; setEarned(e => e + due) }
      else if (!quiet && w.paid > 0) onAward?.(0, { ...entry(false), toastXp: w.paid })
    }
    setPending(0)
    if (isBili(clip)) {
      // Bilibili's embed has no JS API, so playback can't be measured: count time the player is open on this clip,
      // after Play, while the tab is visible, capped at the clip's length (labelled "timed" in the history).
      const cap = clip.seconds || (clip.minutes || 5) * 60
      timer = setInterval(() => {
        if (document.visibilityState !== 'visible' || w.secs >= cap) return
        w.secs++
        if (!w.finished && w.secs >= cap * 0.85) w.finished = true
        setPending(watchXp(w.secs, w.finished) - w.paid)
        if (w.secs % 30 === 0 || (w.finished && w.paid < watchXp(w.secs, true))) { pay(true); setPending(0) }
      }, 1000)
    } else loadYT().then(YT => {
      if (dead || !frame.current) return
      const player = new YT.Player(frame.current)
      playerRef.current = player
      timer = setInterval(() => {
        try {
          if (player.getPlayerState?.() !== 1) return // 1 = playing
          w.secs++
          const dur = player.getDuration?.(), cur = player.getCurrentTime?.()
          if (!w.finished && dur > 0 && cur / dur >= 0.85) w.finished = true
          setPending(watchXp(w.secs, w.finished) - w.paid)
          if (w.secs % 30 === 0 || (w.finished && w.paid < watchXp(w.secs, true))) { pay(true); setPending(0) }
        } catch { /* player not ready yet */ }
      }, 1000)
    })
    return () => { dead = true; clearInterval(timer); pay(false); setPending(0); playerRef.current = null }
  }, [m?.id, started, reloads])

  // Leaving the player also leaves fullscreen.
  useEffect(() => () => { if (document.fullscreenElement) document.exitFullscreen?.() }, [])

  // Warm the next artwork so the backdrop cross-fade is instant.
  useEffect(() => {
    if (!items[i + 1]) return
    const img = new Image()
    img.referrerPolicy = 'no-referrer'
    img.src = artOf(items[i + 1])
  }, [i, items])

  // Smart subtitles, when public/subs/<youtubeId>.json exists (see scripts/vtt-to-subs.mjs).
  // YouTube clips are keyed by video id; Bilibili clips (Whisper transcripts) by their media id.
  const bili = isBili(m)
  const subs = useSubs(bili ? m?.id : m?.youtubeId)
  const [subPrefs, setSubPrefs] = useSubsPrefs()
  const cues = subs.status === 'ok' ? subs.cues : null
  const ytLine = useYouTubeCues(playerRef, bili ? null : cues, { enabled: started, autoPause: subPrefs.autoPause })
  const clockLine = useClockCues(bili ? cues : null, { enabled: started })
  const line = bili ? clockLine : ytLine
  // Tapping into the Bilibili player (it takes focus) is our best signal that the video has started.
  const clockBegun = clockLine.begun, clockStart = clockLine.start
  useEffect(() => {
    if (!bili || !started || !cues || clockBegun) return
    const onBlur = () => setTimeout(() => { if (document.activeElement?.tagName === 'IFRAME') clockStart() }, 0)
    window.addEventListener('blur', onBlur)
    return () => window.removeEventListener('blur', onBlur)
  }, [bili, started, cues, clockBegun, clockStart])
  const touch = typeof window !== 'undefined' && window.matchMedia?.('(pointer: coarse)').matches
  const hasSubs = !!cues && !immersive

  const onWheel = e => { if (Math.abs(e.deltaY) > 24) { setStarted(true); go(e.deltaY > 0 ? 1 : -1) } }
  // Swipe up/down for the next/previous clip; not over the video or controls, not with two fingers, not in immersive mode.
  const onTouchStart = e => {
    wake()
    const t = e.target
    touchY.current = immersive || e.touches.length > 1 || t.closest?.('.cine-screen, .cine-info, button, a') ? null : e.touches[0].clientY
  }
  const onTouchEnd = e => {
    if (touchY.current == null) return
    const dy = touchY.current - e.changedTouches[0].clientY
    if (Math.abs(dy) > 50) { setStarted(true); go(dy > 0 ? 1 : -1) }
    touchY.current = null
  }

  if (!m) {
    return (
      <div className="cine" ref={root}>
        <div className="cine-empty">Nothing to play here yet.<button className="cine-btn" onClick={onClose}>Close</button></div>
      </div>
    )
  }

  const lvl = lvlOf?.(m)
  const yours = lvl != null && m.level >= lvl && m.level <= lvl + 1
  const words = (m.words || []).filter(h => WORD_BY_ID[h])

  return (
    <div ref={root} className={`cine ${idle && started && !immersive ? 'idle' : ''} ${full || immersive ? 'is-full' : ''} ${immersive ? 'immersive' : ''}`} style={{ '--accent': accent }}
      onMouseMove={wake} onWheel={onWheel} onTouchStart={onTouchStart} onTouchEnd={onTouchEnd}
      role="dialog" aria-label="Video player">

      {/* Ambient backdrop: the clip's own artwork, blown up and blurred, cross-fading between clips. */}
      <div className="cine-ambient" aria-hidden="true">
        <div key={m.id} className="cine-ambient-img" style={bgOf(m)}><BiliArt it={m} /></div>
      </div>
      <div className="cine-vignette" aria-hidden="true" />
      <div className="cine-grain" aria-hidden="true" />

      {/* Top bar: progress segments and controls. */}
      <header className="cine-top cine-chrome">
        <div className="cine-label"><span className="cine-dot" />{label}</div>
        <div className="cine-progress" aria-hidden="true">
          {items.slice(0, 40).map((_, k) => <span key={k} className={k < i ? 'done' : k === i ? 'now' : ''} />)}
        </div>
        {(earned + pending) > 0 && <div className="cine-xp" title="XP from watching: 2 per minute played, +5 for finishing a clip">✦ +{earned + pending} XP</div>}
        <div className="cine-count">{String(i + 1).padStart(2, '0')}<small> / {String(n).padStart(2, '0')}</small></div>
        {started && (
          <button className="cine-icon" onClick={() => setReloads(r => r + 1)} title="Reload this clip" aria-label="Reload clip">
            <svg viewBox="0 0 24 24" width="20" height="20" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round"><path d="M20 12a8 8 0 1 1-2.34-5.66" /><path d="M20 4v5h-5" /></svg>
          </button>
        )}
        <button className="cine-icon" onClick={toggleFull} title={full ? 'Exit fullscreen (F)' : 'Fullscreen (F)'} aria-label="Toggle fullscreen">
          {full ? <svg viewBox="0 0 24 24"><path d="M9 4v5H4M15 4v5h5M9 20v-5H4M15 20v-5h5" /></svg>
            : <svg viewBox="0 0 24 24"><path d="M4 9V4h5M20 9V4h-5M4 15v5h5M20 15v5h-5" /></svg>}
        </button>
        <button className="cine-icon" onClick={onClose} title="Close (Esc)" aria-label="Close">
          <svg viewBox="0 0 24 24"><path d="M6 6l12 12M18 6L6 18" /></svg>
        </button>
      </header>

      <main className={`cine-main ${vertical ? "v" : "w"} ${hasSubs ? 'has-subs' : ''}`}>
        {/* Info: big cinematic type, bottom-left. Kept off the video so burned-in subtitles stay visible. */}
        <section key={'info' + m.id} className={`cine-info cine-chrome dir-${dir > 0 ? 'down' : 'up'}`}>
          <div className="cine-eyebrow">{m.topic}</div>
          <h1 className="cine-title">{cleanTitle(m.title)}</h1>
          <div className="cine-creator">{m.creator}</div>
          <div className="cine-tags">
            <span className="cine-tag lvl">HSK {m.level}{m.level >= 6 ? '+' : ''}</span>
            {yours && <span className="cine-tag hot">★ Your level</span>}
            {m.pace && <span className="cine-tag">{PACE[m.pace]}</span>}
            {SUBS[m.subtitles] && <span className="cine-tag">{SUBS[m.subtitles]}</span>}
            {m.minutes && m.format !== 'short' && <span className="cine-tag">{m.minutes} min</span>}
            {isBili(m) && <span className="cine-tag" title="Bilibili's player can't report playback, so XP counts time this clip is open after Play (up to its length). It may start muted: tap the volume icon.">bilibili · timed XP</span>}
          </div>
          {m.why && <p className="cine-why">{m.why}</p>}
          {words.length > 0 && (
            <div className="cine-words">
              <span className="cine-words-label">Listen for</span>
              {words.map(h => <span key={h} className="cine-word" title={`${WORD_BY_ID[h].p} · ${WORD_BY_ID[h].e}`}>{h}<small>{WORD_BY_ID[h].p}</small></span>)}
            </div>
          )}
        </section>

        {/* The screen. */}
        <div key={'v' + m.id + ':' + reloads} className={`cine-screen ${vertical ? 'vertical' : 'wide'} dir-${dir > 0 ? 'down' : 'up'}`}>
          {started ? (
            isBili(m) ? (
              <iframe src={biliEmbed(m.bvid)} title={m.title} allow="autoplay; fullscreen; encrypted-media; picture-in-picture"
                referrerPolicy="strict-origin-when-cross-origin" allowFullScreen />
            ) : <iframe
              ref={frame}
              src={embed(m.youtubeId)}
              title={m.title}
              allow="accelerometer; autoplay; clipboard-write; encrypted-media; gyroscope; picture-in-picture; web-share; fullscreen"
              referrerPolicy="strict-origin-when-cross-origin"
              allowFullScreen
            />
          ) : (
            <button className="cine-poster" onClick={() => setStarted(true)} style={bgOf(m)}>
              <BiliArt it={m} />
              <span className="cine-play"><svg viewBox="0 0 24 24"><path d="M8 5v14l11-7z" /></svg></span>
              <span className="cine-poster-hint">Play<span className="cine-keys"> · <kbd>F</kbd> fullscreen · <kbd>↓</kbd> next</span></span>
            </button>
          )}
        </div>

        {hasSubs && (
          <section className="cine-subs" key={'subs' + m.id}>
            {bili && started && (
              <div className="cine-clock">
                {!clockLine.begun ? <>
                  <span className="muted">Press play on the video, then:</span>
                  <button className="cine-clock-btn go" onClick={clockLine.start}>▶ Start subtitles</button>
                </> : <>
                  <span className="muted">Subtitles run on a timer here.</span>
                  <button className="cine-clock-btn" onClick={clockLine.toggle}>{clockLine.running ? '⏸ Pause subs' : '▶ Resume subs'}</button>
                </>}
                {clockLine.begun && <>
                  <button className="cine-clock-btn" onClick={() => clockLine.nudge(-1)} aria-label="Subtitles 1 second earlier">−1s</button>
                  <button className="cine-clock-btn" onClick={() => clockLine.nudge(1)} aria-label="Subtitles 1 second later">+1s</button>
                </>}
                {touch && <a className="cine-clock-out" href={m.url} target="_blank" rel="noopener noreferrer">Video won't play on your phone? Open it in Bilibili ↗</a>}
              </div>
            )}
            <SmartSubs dark cues={cues} active={line.active} prefs={subPrefs} setPrefs={setSubPrefs}
              onJump={k => { setStarted(true); line.jump(k) }} onPrev={() => line.jump(Math.max(0, line.active - 1))}
              onNext={() => line.jump(line.active + 1)} onReplay={() => line.jump(line.active)}
              onWordTap={line.pause} state={state} onAddReview={onAddReview}
              empty={bili ? (clockLine.begun ? '…' : 'Subtitles wait for you: start the video, then tap ▶ Start subtitles') : started ? '…' : 'Press play · subtitles follow the video, tap any word'} />
          </section>
        )}

        {/* Right rail: navigation. */}
        <nav className="cine-rail cine-chrome">
          <button className="cine-round" onClick={() => go(-1)} disabled={i === 0} title="Previous (↑)" aria-label="Previous">
            <svg viewBox="0 0 24 24"><path d="M6 15l6-6 6 6" /></svg>
          </button>
          <button className="cine-round primary" onClick={() => { setStarted(true); go(1) }} disabled={i >= n - 1} title="Next (↓)" aria-label="Next">
            <svg viewBox="0 0 24 24"><path d="M6 9l6 6 6-6" /></svg>
          </button>
          <a className="cine-round" href={m.url} target="_blank" rel="noopener noreferrer" title={isBili(m) ? 'Open on Bilibili' : 'Open on YouTube'} aria-label={isBili(m) ? 'Open on Bilibili' : 'Open on YouTube'}>
            <svg viewBox="0 0 24 24"><path d="M14 4h6v6M20 4l-9 9M18 14v5a1 1 0 0 1-1 1H5a1 1 0 0 1-1-1V7a1 1 0 0 1 1-1h5" /></svg>
          </a>
        </nav>
      </main>

      {immersive && (
        <button className="cine-exit" onClick={() => setImmersive(false)} aria-label="Exit full screen" title="Exit full screen">
          <svg viewBox="0 0 24 24"><path d="M9 4v5H4M15 4v5h5M9 20v-5H4M15 20v-5h5" /></svg>
        </button>
      )}

      {/* Up next, bottom-right. */}
      {items[i + 1] && (
        <button className="cine-next cine-chrome" onClick={() => { setStarted(true); go(1) }}>
          <span className="cine-next-img" style={bgOf(items[i + 1])}><BiliArt it={items[i + 1]} /></span>
          <span className="cine-next-text"><small>Up next</small>{items[i + 1].topic || cleanTitle(items[i + 1].title)}</span>
        </button>
      )}
    </div>
  )
}
