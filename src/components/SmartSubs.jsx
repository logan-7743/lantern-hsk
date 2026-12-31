// Smart subtitles (Language Reactor / Migaku style), shared by the Cinema player and Theater episodes.
// The current line shows 汉字 with pinyin above each word, English below, and every word is tappable for a
// popover (pinyin, meaning, HSK level, ▶ say it, + Review). A transcript list follows playback; tap a line to jump.
//
// Cue data is built offline (scripts/build-subs.mjs for Theater, scripts/vtt-to-subs.mjs for YouTube captions) and
// lazy-loaded from public/subs/<id>.json, so the main bundle carries no dictionary or pinyin library:
//   cues: [{ start?, end?, s?, zh, en, tokens: [{ t, p?, e?, hsk? }] }]   (tokens without p are punctuation)
import { useCallback, useEffect, useLayoutEffect, useRef, useState } from 'react'
import { WORD_BY_ID } from '../data/index'
import { speak } from '../lib/speech'
import { hashId } from '../lib/cards'
import { inVideoDeck } from '../lib/store'
import { LOOKUP, answered } from '../lib/answers'
import './smartsubs.css'

// ---------- data ----------
let indexP = null
const fileCache = new Map()
const getJson = url => fetch(url).then(r => (r.ok ? r.json() : null)).catch(() => null) // a missing file falls back to index.html: not JSON
// Subtitle files for an id ('ep-parcel', a YouTube id …). public/subs/index.json lists which ids have one.
export function loadSubs(id) {
  if (!id) return Promise.resolve(null)
  indexP ||= getJson('/subs/index.json').then(x => new Set(x?.ids || []))
  return indexP.then(ids => {
    if (!ids.has(id)) return null
    if (!fileCache.has(id)) fileCache.set(id, getJson(`/subs/${encodeURIComponent(id)}.json`).then(d => (d?.cues?.length ? d.cues : null)))
    return fileCache.get(id)
  })
}
// { status: 'loading' | 'none' | 'ok', cues }
export function useSubs(id, fallback) {
  const [st, setSt] = useState({ id: null, status: 'loading', cues: null })
  useEffect(() => {
    let live = true
    setSt({ id, status: 'loading', cues: null })
    loadSubs(id).then(cues => {
      if (!live) return
      const c = cues || fallback?.() || null
      setSt({ id, status: c ? 'ok' : 'none', cues: c })
    })
    return () => { live = false }
  }, [id])
  return st.id === id ? st : { status: 'loading', cues: null }
}

// Index of the line being spoken at time t (seconds): the last line that has started (so a line stays up through a
// short pause), or -1 before the first one.
export function cueAt(cues, t) {
  if (!cues?.length || !(t >= 0)) return -1
  let lo = 0, hi = cues.length - 1, ans = -1
  while (lo <= hi) { const mid = (lo + hi) >> 1; if (cues[mid].start <= t + 0.05) { ans = mid; lo = mid + 1 } else hi = mid - 1 }
  return ans
}

// Keeps a YouTube iframe player (playerRef.current: YT.Player) in step with timed cues: polls 4×/s while playing,
// auto-pauses at the end of a line when asked, and seeks for prev / next / replay / jump.
export function useYouTubeCues(playerRef, cues, { enabled = true, autoPause = false } = {}) {
  const [active, setActive] = useState(-1)
  const armed = useRef(-1) // the line that should pause at its end (auto-pause)
  const opts = useRef({ autoPause }); opts.current.autoPause = autoPause
  useEffect(() => { setActive(-1); armed.current = -1 }, [cues])
  useEffect(() => {
    if (!enabled || !cues?.length) return
    let last = -1
    const iv = setInterval(() => {
      const p = playerRef.current
      try {
        if (!p?.getCurrentTime) return
        const t = p.getCurrentTime()
        const k = cueAt(cues, t)
        if (k !== last) { last = k; setActive(k) }
        const playing = p.getPlayerState?.() === 1
        if (!playing) return
        if (opts.current.autoPause) {
          if (armed.current < 0 && k >= 0 && t < cues[k].end - 0.2) armed.current = k
          const a = armed.current
          if (a >= 0 && t >= cues[a].end - 0.08) { p.pauseVideo(); armed.current = -1 }
        } else armed.current = -1
      } catch { /* player not ready */ }
    }, 250)
    return () => clearInterval(iv)
  }, [cues, enabled])
  const jump = useCallback(k => {
    const p = playerRef.current
    if (!cues?.[k] || !p?.seekTo) return
    try { p.seekTo(Math.max(0, cues[k].start - 0.05), true); p.playVideo?.() } catch { /* not ready */ }
    armed.current = k
    setActive(k)
  }, [cues])
  const pause = useCallback(() => { try { playerRef.current?.pauseVideo?.() } catch { /* not ready */ } }, [])
  return { active, jump, pause }
}

// Bilibili's embedded player exposes no playback time, so its subtitles run on a local clock. It waits until the
// learner starts the video (start(), or tapping into the player), then tapping a line or pause/nudge keep it in step.
export function useClockCues(cues, { enabled = true } = {}) {
  const [active, setActive] = useState(-1)
  const [running, setRunning] = useState(false)
  const [begun, setBegun] = useState(false)
  const clock = useRef({ base: 0, at: 0, running: false })
  const now = () => { const c = clock.current; return c.running ? c.base + (performance.now() - c.at) / 1000 : c.base }
  const set = (t, run) => { clock.current = { base: Math.max(0, t), at: performance.now(), running: run }; setRunning(run) }
  useEffect(() => { setActive(-1); setBegun(false); set(0, false) }, [cues, enabled])
  useEffect(() => {
    if (!cues?.length) return
    let last = -1
    const iv = setInterval(() => { const k = cueAt(cues, now()); if (k !== last) { last = k; setActive(k) } }, 200)
    return () => clearInterval(iv)
  }, [cues])
  const jump = useCallback(k => { if (cues?.[k]) { set(cues[k].start, true); setBegun(true); setActive(k) } }, [cues])
  const start = useCallback(() => { set(0, true); setBegun(true) }, [])
  const toggle = useCallback(() => { set(now(), !clock.current.running); setBegun(true) }, [])
  const nudge = useCallback(d => set(now() + d, clock.current.running), [])
  return { active, jump, pause: undefined, start, toggle, nudge, running, begun }
}

// ---------- review status ----------
export const isCourseWord = t => !!WORD_BY_ID[t]
export const inReview = (state, t) => (WORD_BY_ID[t] ? !!state?.words?.[t] : inVideoDeck(state || {}, hashId(t)))
// The card a non-course word becomes in the "From videos" deck.
export const videoCard = (tok, line) => ({ id: hashId(tok.t), front: tok.t, back: [tok.p, tok.e].filter(Boolean).join(' · '), note: line || undefined })

// ---------- preferences ----------
const PREF_KEY = 'lantern-subs-prefs'
const DEFAULTS = { zh: true, py: true, en: true, blur: false, list: false, autoPause: false }
function usePrefs() {
  const [prefs, setPrefs] = useState(() => {
    try { return { ...DEFAULTS, ...JSON.parse(localStorage.getItem(PREF_KEY)) } } catch { return DEFAULTS }
  })
  useEffect(() => { try { localStorage.setItem(PREF_KEY, JSON.stringify(prefs)) } catch { /* private mode */ } }, [prefs])
  return [prefs, patch => setPrefs(p => ({ ...p, ...(typeof patch === 'function' ? patch(p) : patch) }))]
}
export { usePrefs as useSubsPrefs }

const isWord = tok => !!tok.p
const stop = e => e.stopPropagation()

// Props:
//   cues, active (index or -1)
//   onJump(k), onPrev(), onNext(), onReplay()     transport (optional; Theater has its own buttons)
//   onWordTap()                                   e.g. pause playback while a word is looked up
//   prefs, setPrefs                               from useSubsPrefs() (the parent may need autoPause)
//   state, onAddReview(tok, line)                 "+ Review"
//   dark                                          on the Cinema's black background
//   speakers (bool), empty (node shown with no active line)
//   hidden(k)                                     lines whose text must not be shown yet (dictation)
//   noLine                                        leave the current line out (its place is taken by something else)
export default function SmartSubs({ cues, active, onJump, onPrev, onNext, onReplay, onWordTap, prefs, setPrefs, state, onAddReview, dark, speakers, empty, hidden, noLine, className = '' }) {
  const cue = cues?.[active]
  const secret = !!cue && !!hidden?.(active)
  const [pop, setPop] = useState(null) // { k (token index), cue, x, y, w } relative to the root
  const [shown, setShown] = useState(-1) // line whose blurred English was tapped
  const root = useRef(null)
  const list = useRef(null)

  useEffect(() => { setPop(null) }, [active, secret])
  // Close the popover on Escape (before the players' own Escape handlers) or a tap elsewhere.
  useEffect(() => {
    if (!pop) return
    const key = e => { if (e.key === 'Escape') { e.stopImmediatePropagation(); e.preventDefault(); setPop(null) } }
    const down = e => { if (!e.target.closest?.('.ss-pop, .ss-w')) setPop(null) }
    window.addEventListener('keydown', key, true)
    document.addEventListener('pointerdown', down, true)
    return () => { window.removeEventListener('keydown', key, true); document.removeEventListener('pointerdown', down, true) }
  }, [pop])
  // Keep the active transcript line in view (scrolling only the list, never the page).
  useLayoutEffect(() => {
    const el = list.current?.querySelector('.ss-li.on')
    if (!el || !prefs.list) return
    const l = list.current
    const top = el.offsetTop - l.offsetTop
    if (top < l.scrollTop + 8 || top + el.offsetHeight > l.scrollTop + l.clientHeight - 8) l.scrollTo({ top: top - l.clientHeight / 3, behavior: 'smooth' })
  }, [active, prefs.list])

  function tap(e, k) {
    const b = e.currentTarget.getBoundingClientRect(), r = root.current.getBoundingClientRect()
    if (pop && pop.k === k && pop.cue === active) return setPop(null)
    setPop({ k, cue: active, x: b.left - r.left + b.width / 2, y: b.top - r.top, w: r.width })
    onWordTap?.()
  }
  const toggle = k => setPrefs({ [k]: !prefs[k] })
  const tok = pop && cues?.[pop.cue]?.tokens[pop.k]
  const enHidden = prefs.blur && shown !== active

  return (
    <div ref={root} className={`ss ${dark ? 'dark' : ''} ${className}`} onTouchStart={stop} onTouchEnd={stop} onWheel={stop}>
      {!noLine && <div className="ss-line" aria-live="polite">
        {secret ? <div className="ss-empty">{speakers && cue.s && <div className="ss-who">{cue.s}</div>}Listen…</div> : cue ? (
          <div className="ss-cue" key={active}>
            {speakers && cue.s && <div className="ss-who">{cue.s}</div>}
            {(prefs.zh || prefs.py) && (
              <div className={`ss-zh ${prefs.zh ? '' : 'py-only'} ${prefs.py && prefs.zh ? 'ruby' : ''}`}>
                {cue.tokens.map((t, k) => isWord(t) ? (
                  <button key={k} className={`ss-w ${pop?.k === k && pop.cue === active ? 'on' : ''} ${WORD_BY_ID[t.t] ? 'course' : ''}`} onClick={e => tap(e, k)}>
                    {prefs.zh && prefs.py ? <ruby>{t.t}<rt>{t.p}</rt></ruby> : prefs.zh ? t.t : t.p}
                  </button>
                ) : <span key={k} className="ss-p">{t.t}</span>)}
              </div>
            )}
            {prefs.en && cue.en && (
              <button className={`ss-en ${enHidden ? 'blur' : ''}`} onClick={() => setShown(enHidden ? active : -1)} title={enHidden ? 'Tap to show the English' : prefs.blur ? 'Tap to hide again' : undefined}
                tabIndex={prefs.blur ? 0 : -1}>
                {cue.en}
              </button>
            )}
            {!prefs.zh && !prefs.py && !prefs.en && <div className="ss-off">Subtitles hidden · listen only</div>}
          </div>
        ) : <div className="ss-empty">{empty ?? 'Subtitles appear here · tap any word'}</div>}
      </div>}

      <div className="ss-bar">
        {(onPrev || onReplay || onNext) && (
          <div className="ss-group ss-transport">
            {onPrev && <button className="ss-btn" onClick={onPrev} disabled={active <= 0} title="Previous line" aria-label="Previous line"><Icon d="M15 6l-6 6 6 6" /></button>}
            {onReplay && <button className="ss-btn" onClick={onReplay} disabled={active < 0} title="Replay line" aria-label="Replay line"><Icon d="M4 12a8 8 0 1 0 2.34-5.66M4 4v5h5" /></button>}
            {onNext && <button className="ss-btn" onClick={onNext} disabled={!cues || active >= cues.length - 1} title="Next line" aria-label="Next line"><Icon d="M9 6l6 6-6 6" /></button>}
          </div>
        )}
        <div className="ss-group" role="group" aria-label="Subtitle layers">
          <button className={`ss-chip ${prefs.zh ? 'on' : ''}`} onClick={() => toggle('zh')} aria-pressed={prefs.zh}>汉字</button>
          <button className={`ss-chip ${prefs.py ? 'on' : ''}`} onClick={() => toggle('py')} aria-pressed={prefs.py}>拼音</button>
          <button className={`ss-chip ${prefs.en ? 'on' : ''}`} onClick={() => toggle('en')} aria-pressed={prefs.en}>EN</button>
          {prefs.en && <button className={`ss-chip ${prefs.blur ? 'on' : ''}`} onClick={() => { toggle('blur'); setShown(-1) }} aria-pressed={prefs.blur} title="Blur the English until you tap it">Blur EN</button>}
        </div>
        <div className="ss-group ss-right">
          <button className={`ss-chip ${prefs.autoPause ? 'on' : ''}`} onClick={() => toggle('autoPause')} aria-pressed={prefs.autoPause} title="Pause after each line">
            <Icon d="M9 6v12M15 6v12" small /> Auto-pause
          </button>
          <button className={`ss-chip ${prefs.list ? 'on' : ''}`} onClick={() => toggle('list')} aria-pressed={prefs.list} title="Show the transcript">
            <Icon d="M5 7h14M5 12h14M5 17h9" small /> Transcript
          </button>
        </div>
      </div>

      {prefs.list && cues?.length > 0 && (
        <ol className="ss-list" ref={list}>
          {cues.map((c, k) => (
            <li key={k}>
              <button className={`ss-li ${k === active ? 'on' : ''} ${k < active ? 'past' : ''}`} onClick={() => onJump?.(k)}>
                {c.start != null && <span className="ss-t">{fmt(c.start)}</span>}
                {speakers && c.s && <span className="ss-t">{c.s}</span>}
                <span className="ss-li-text">
                  <span className="ss-li-zh">{hidden?.(k) ? '•••' : c.zh}</span>
                  {prefs.en && c.en && !hidden?.(k) && <span className={`ss-li-en ${prefs.blur && k >= active ? 'blur' : ''}`}>{c.en}</span>}
                </span>
              </button>
            </li>
          ))}
        </ol>
      )}

      {tok && (
        <WordPop tok={tok} line={cues[pop.cue].zh} at={pop} state={state} onAddReview={onAddReview} onClose={() => setPop(null)} />
      )}
    </div>
  )
}

function WordPop({ tok, line, at, state, onAddReview, onClose }) {
  const ref = useRef(null)
  const [left, setLeft] = useState(at.x)
  const course = WORD_BY_ID[tok.t]
  const hsk = tok.hsk || course?.level
  const has = inReview(state, tok.t)
  useEffect(() => { answered({ s: 'look', k: 'listen', q: tok.t, o: LOOKUP, l: hsk }) }, [tok.t])
  // Centre on the word, but stay inside the subtitle box.
  useLayoutEffect(() => {
    const w = ref.current?.offsetWidth || 0
    setLeft(Math.max(w / 2 + 6, Math.min(at.w - w / 2 - 6, at.x)))
  }, [at.x, at.w, tok.t])
  return (
    <div ref={ref} className="ss-pop" style={{ left, bottom: `calc(100% - ${at.y}px + 10px)` }} role="dialog" aria-label={`${tok.t}: ${tok.e || ''}`}>
      <button className="ss-pop-x" onClick={onClose} aria-label="Close">✕</button>
      <div className="ss-pop-head">
        <span className="ss-pop-zh">{tok.t}</span>
        <span className="ss-pop-py">{tok.p}</span>
      </div>
      <div className="ss-pop-en">{tok.e || course?.e || <span className="ss-dim">No gloss yet</span>}</div>
      <div className="ss-pop-tags">
        {hsk && <span className="ss-tag">HSK {hsk}</span>}
        {course && <span className="ss-tag course">In your course</span>}
      </div>
      <div className="ss-pop-btns">
        <button className="ss-pbtn" onClick={() => speak(tok.t, 0.85)}><Icon d="M8 5v14l11-7z" fill small /> Play</button>
        {onAddReview && (has
          ? <span className="ss-pbtn done">✓ In review</span>
          : <button className="ss-pbtn add" onClick={() => onAddReview(tok, line)}>+ Review</button>)}
      </div>
    </div>
  )
}

const fmt = s => `${Math.floor(s / 60)}:${String(Math.floor(s % 60)).padStart(2, '0')}`
function Icon({ d, small, fill }) {
  return (
    <svg viewBox="0 0 24 24" width={small ? 14 : 18} height={small ? 14 : 18} fill={fill ? 'currentColor' : 'none'} stroke={fill ? 'none' : 'currentColor'}
      strokeWidth="2.2" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true"><path d={d} /></svg>
  )
}
