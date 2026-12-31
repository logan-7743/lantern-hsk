// "Watch with dictation" for the video player: playback stops after each spoken line and the learner types it.
// useDictation() drives the <video>; DictationBar is the switch; DictationPanel is the question and the feedback.
// The rules (which lines, where to stop, what is hidden, the score) are in src/lib/dictation.js.
import { useCallback, useEffect, useReducer, useRef, useState } from 'react'
import { DUNNO, RIGHT, WRONG, answered } from '../lib/answers'
import { OFF, dictate, dictationScore, gradeLine, isHidden, startOf, stopAt } from '../lib/dictation'
import { sfx } from '../lib/sfx'
import { percent } from '../lib/score'
import { runs, wordsHeard } from '../lib/transcribe'
import './theater-dictation.css'

const SLOW = 0.7
const none = []

export function useDictation(video, cues, { level, onAnswer } = {}) {
  const [s, send] = useReducer(dictate, OFF)
  const [marks, setMarks] = useState(null) // gradeLine() of the line just answered
  const st = useRef(s); st.current = s
  const own = useRef(-1) // where we moved the video ourselves; any other seek is the learner's
  const heardAt = useRef(0)
  const list = cues || none
  const act = a => { const m = { cues: list, ...a }; st.current = dictate(st.current, m); send(m) } // st is current at once: several can come in one tick

  const seek = t => { const v = video.current; own.current = t; v.currentTime = t }
  const play = (rate = 1) => { const v = video.current; v.playbackRate = rate; v.play().catch(() => {}) }

  // Stop at the end of the line. timeupdate as well as frames, because frames stop while the tab is in the background.
  useEffect(() => {
    const v = video.current
    if (!v || !s.on || s.line < 0) return
    const stop = stopAt(list, s.line)
    let raf = 0
    const check = () => {
      const now = st.current
      if (!now.on || now.line !== s.line || v.paused || v.seeking) return
      if (v.currentTime < Math.min(stop, (v.duration || Infinity) - 0.05)) return
      v.pause()
      v.playbackRate = 1
      if (v.currentTime > stop + 0.15) seek(stop)
      if (now.phase !== 'watch') return // a replay
      heardAt.current = performance.now()
      setMarks(null)
      act({ type: 'reach' })
      if (document.fullscreenElement) document.exitFullscreen?.().catch(() => {})
      else if (v.webkitDisplayingFullscreen) v.webkitExitFullscreen?.()
    }
    const tick = () => { check(); raf = requestAnimationFrame(tick) }
    raf = requestAnimationFrame(tick)
    v.addEventListener('timeupdate', check)
    return () => { cancelAnimationFrame(raf); v.removeEventListener('timeupdate', check) }
  }, [s.on, s.line, list])

  // The learner moved the video with its own controls.
  useEffect(() => {
    const v = video.current
    if (!v || !s.on) return
    const moved = () => {
      if (Math.abs(v.currentTime - own.current) < 0.05) return
      own.current = -1
      act({ type: 'seek', t: v.currentTime })
    }
    v.addEventListener('seeking', moved)
    return () => v.removeEventListener('seeking', moved)
  }, [s.on, list])

  // On to the next line. If the pause came a moment late, step back so its first sound is not lost.
  const onward = k => {
    const next = list[k + 1], v = video.current
    if (next && v.currentTime > next.start - 0.03 && v.currentTime < next.start + 0.5) seek(Math.max(0, next.start - 0.05))
    play()
  }
  const toggle = () => {
    if (!st.current.on) return act({ type: 'on', t: list.length && video.current.currentTime > 0 ? video.current.currentTime : -1 })
    const { phase, line } = st.current
    act({ type: 'off' })
    setMarks(null)
    video.current.playbackRate = 1
    if (phase !== 'watch' && video.current.paused) onward(line)
  }
  const replay = slow => { const k = st.current.line; if (k < 0) return; seek(startOf(list, k)); play(slow ? SLOW : 1) }
  const jump = k => { act({ type: 'seek', k }); seek(startOf(list, k)); play() }
  const next = () => { const k = st.current.line; act({ type: 'next' }); onward(k) }
  const skip = () => { const k = st.current.line; act({ type: 'skip' }); onward(k) }
  function answer(text) { // null: I don't know
    if (st.current.phase !== 'answer') return
    const cue = list[st.current.line], d = gradeLine(cue.zh, text || ''), heard = wordsHeard(d)
    const ms = performance.now() - heardAt.current
    answered({
      s: 'tdict', k: 'listen', v: 'type', q: cue.zh, o: text == null ? DUNNO : d.score === 1 ? RIGHT : WRONG, c: text, ms, l: level,
      w: heard.map(({ word, ok }) => (ok ? '' : '-') + word.h), p: [d.points.got, d.points.of],
    })
    heard.forEach(({ word, ok }) => onAnswer?.(word.h, ok, { ms, skill: 'listen' }))
    d.score === 1 ? sfx.correct() : sfx.wrong()
    video.current.pause()
    video.current.playbackRate = 1
    setMarks({ ...d, dunno: text == null })
    act({ type: 'answer', points: d.points })
  }
  const restart = () => { setMarks(null); act({ type: 'restart' }) }
  const hidden = useCallback(k => isHidden(s, list, k), [s, list])
  return { ...s, marks, cue: list[s.line], waiting: s.on && s.phase !== 'watch', hidden, score: dictationScore(s.res), toggle, replay, jump, next, skip, answer, restart }
}

export function DictationBar({ d, disabled }) {
  const { lines, pct } = d.score
  return (
    <div className="tdi-bar">
      <button className={`tdi-switch ${d.on ? 'on' : ''}`} role="switch" aria-checked={d.on} disabled={disabled} onClick={d.toggle}>
        <span className="tdi-knob" aria-hidden="true" /><span>Dictation <span className="tdi-zh">听写</span></span>
      </button>
      <span className="tdi-note" role="status">
        {lines > 0 ? <><b>{pct}%</b> caught · {lines} line{lines > 1 ? 's' : ''}</>
          : d.on ? (d.line < 0 ? 'No more lines to type' : 'Stops after each line') : 'Stop after each line and type it'}
      </span>
    </div>
  )
}

export function DictationPanel({ d }) {
  if (!d.waiting || !d.cue) return null
  return d.phase === 'result' ? <Result key={`r${d.line}`} d={d} /> : <Ask key={d.line} d={d} />
}

const Replays = ({ d }) => (
  <>
    <button className="tdi-btn" onClick={() => d.replay(false)}>↻ Replay</button>
    <button className="tdi-btn" onClick={() => d.replay(true)}>🐢 Slow</button>
  </>
)

// Mounted anew for each line, so nothing typed for one line can end up in the next.
function Ask({ d }) {
  const [text, setText] = useState('')
  const [en, setEn] = useState(false)
  const box = useRef(null), root = useRef(null)
  const ready = /[\p{Script=Han}\d]/u.test(text)
  useEffect(() => { box.current?.focus({ preventScroll: true }); root.current?.scrollIntoView({ block: 'nearest' }) }, [])
  const key = e => {
    if (e.key !== 'Enter' || e.nativeEvent.isComposing || e.keyCode === 229) return // Enter that picks a word in a Chinese keyboard
    e.preventDefault()
    if (ready && !e.repeat) d.answer(text)
  }
  // The replay buttons keep the cursor (and a phone's keyboard) in the box.
  const keep = e => { if (e.target.closest('.tdi-row')) e.preventDefault() }
  return (
    <section className="tdi" ref={root} data-keep-in-view aria-label="Dictation">
      <div className="tdi-row" onMouseDown={keep}>
        <b className="tdi-q">{d.cue.s ? <><span className="tdi-zh">{d.cue.s}</span>: what did they say?</> : 'What did they say?'}</b>
        <Replays d={d} />
      </div>
      <textarea ref={box} className="text-in zh-in tdi-in" rows={2} value={text} onChange={e => setText(e.target.value)} onKeyDown={key} aria-label="Type what you heard"
        autoCapitalize="off" autoCorrect="off" autoComplete="off" spellCheck={false} enterKeyHint="done" placeholder="Type what you heard, in Chinese…" />
      <div className="tdi-row tdi-acts">
        <button className="btn primary small" disabled={!ready} onClick={() => d.answer(text)}>Check</button>
        <button className="tdi-btn" onClick={() => d.answer(null)}>I don’t know</button>
        <button className="tdi-btn" onClick={d.skip}>Skip line</button>
        <button className="tdi-link" onClick={() => setEn(x => !x)}>{en ? d.cue.en : 'Show English'}</button>
      </div>
    </section>
  )
}

function Result({ d }) {
  const go = useRef(null), root = useRef(null), m = d.marks
  useEffect(() => { go.current?.focus({ preventScroll: true }); root.current?.scrollIntoView({ block: 'nearest' }) }, [])
  if (!m) return null
  const all = m.score === 1
  return (
    <section className={`tdi ${all ? 'ok' : ''}`} ref={root} aria-label="Dictation">
      <div className="tdi-row"><b className="tdi-q" role="status">{m.dunno ? 'Here it is' : all ? '✓ Every character!' : `${percent(m.score)}% caught`}</b><Replays d={d} /></div>
      <div className="tdi-line">{runs(m.line).map((r, k) => (r.ok ? <span key={k}>{r.t}</span> : <span key={k} className="tdi-miss">{r.t}</span>))}</div>
      {!m.dunno && m.extra > 0 && <div className="tdi-yours"><small>You wrote </small>{runs(m.input).map((r, k) => <span key={k} className={r.ok ? '' : 'tdi-wrong'}>{r.t}</span>)}</div>}
      <div className="tdi-row tdi-acts">
        {/* A held-down Enter must not run straight through the feedback. */}
        <button ref={go} className="btn primary small" onKeyDown={e => { if (e.repeat) e.preventDefault() }} onClick={d.next}>Continue ▶</button>
      </div>
    </section>
  )
}
