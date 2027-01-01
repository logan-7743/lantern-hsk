import { useEffect, useMemo, useRef, useState } from 'react'
import HanziWriter from 'hanzi-writer'
import { CHARS, blank, canWrite, dueWriting, findChars, pickWriting, strokesUrl, wordFor, writingOrder, writingSteps, wroteIt } from '../lib/writing'
import { speak } from '../lib/speech'
import { sfx } from '../lib/sfx'
import { confetti } from '../lib/confetti'
import { BackGuard } from '../lib/nav'
import { DUNNO, RIGHT, WRONG, answered } from '../lib/answers'

const PAGE = 60

export default function Writing({ state, onAnswer, onDone, onOpen }) {
  const writing = state.writing || {}, words = state.words || {}
  const [run, setRun] = useState(null) // { n, steps }
  const [q, setQ] = useState('')
  const [shown, setShown] = useState(PAGE)
  // Fixed while the page is open, so cards don't move around under your finger.
  const order = useMemo(() => {
    const started = Object.keys(writing).filter(c => CHARS.includes(c)).sort((a, b) => writing[b].last - writing[a].last)
    return [...new Set([...started, ...writingOrder(words, state.track)])]
  }, [run])
  const start = (chars, trace) => { setRun({ n: (run?.n || 0) + 1, steps: writingSteps(chars, writing, trace) }); onOpen(true); window.scrollTo(0, 0) }
  const close = () => { setRun(null); onOpen(false); window.scrollTo(0, 0) }
  const next = () => start(pickWriting(state))

  if (run) return <><BackGuard onBack={close} /><Session key={run.n} first={run.steps} words={words} onAnswer={onAnswer} onDone={onDone} onClose={close} onAgain={next} /></>

  const due = dueWriting(writing).length, can = CHARS.filter(c => canWrite(writing[c])).length
  const list = findChars(q, order)
  return (
    <>
      <div className="page-head words-head-row">
        <div>
          <h1>Writing</h1>
          <p className="muted">Trace a character with your finger, then write it from memory. The strokes are checked as you go.{can > 0 && ` · ${can} you can write`}{due > 0 && ` · ${due} to practice again`}</p>
        </div>
        <button className="btn primary" onClick={next}>Practice 5</button>
      </div>
      <input className="text-in search" placeholder="Find a character: 理, xuexi, water…" value={q} onChange={e => { setQ(e.target.value); setShown(PAGE) }} />
      {!list.length && <div className="panel empty muted">Nothing matches.</div>}
      <div className="ch-grid wr-grid">
        {list.slice(0, shown).map(c => {
          const r = writing[c], w = wordFor(c, words)
          return (
            <button key={c} className={`ch-card ${canWrite(r) ? 'known' : ''}`} onClick={() => start([c], true)}>
              <span className="ch-zh">{c}</span><span className="ch-en">{w.h === c ? w.p : w.h}</span>
              <small>{canWrite(r) ? '✓ can write' : r ? 'Learning' : 'New'}</small>
            </button>
          )
        })}
      </div>
      {list.length > shown && <button className="btn soft wide wr-more" onClick={() => setShown(n => n + PAGE)}>Show more ({list.length - shown} left)</button>}
      <p className="muted small wr-credit">Stroke shapes from Make Me a Hanzi and Arphic Technology (<a href="/strokes/ARPHICPL.TXT" target="_blank" rel="noreferrer">licence</a>).</p>
    </>
  )
}

// again: the label of the button that starts another round (left out: no such button). back: the label of the way out.
export function Session({ first, words, onAnswer, onDone, onClose, onAgain, back = 'Back to writing' }) {
  const [steps, setSteps] = useState(first)
  const [i, setI] = useState(0)
  const [res, setRes] = useState(null) // { ok, strokes, mistakes } once the character is finished
  const [right, setRight] = useState(0)
  const [failed, setFailed] = useState(0) // characters whose strokes would not load
  const cont = useRef(null)
  const total = useMemo(() => new Set(first.map(s => s.c)).size, [])
  const step = steps[i]
  useEffect(() => { if (res) cont.current?.focus({ preventScroll: true }) }, [res])

  function finish(strokes, mistakes, helped, gaveUp) {
    const { c, kind, retry } = step
    const ok = kind === 'trace' || wroteIt(mistakes, strokes, helped)
    ok ? sfx.correct() : sfx.wrong()
    speak(wordFor(c, words).h)
    setRes({ ok, mistakes })
    if (kind === 'memory') answered({ s: 'hand', k: 'hand', q: c, o: ok ? RIGHT : gaveUp ? DUNNO : WRONG, w: [wordFor(c, words).h], n: retry })
    if (kind === 'trace' || retry) return // only the first try from memory counts
    onAnswer(c, ok)
    if (ok) setRight(n => n + 1)
    else setSteps(all => [...all, { c, kind: 'trace', retry: true, key: c + 'rt' }, { c, kind: 'memory', retry: true, key: c + 'rm' }])
  }
  function move(to, list = steps, lost = failed) {
    setRes(null); setI(to); window.scrollTo(0, 0)
    if (to < list.length) return
    const n = total - lost
    if (n > 0) { onDone(right, n); sfx.complete(); if (right >= n * 0.8) confetti() }
  }
  // Without its strokes a character can't be practised: leave it out and don't count it.
  function drop() {
    const list = steps.filter((s, k) => k < i || s.c !== step.c)
    setSteps(list); setFailed(failed + 1); move(i, list, failed + 1)
  }

  if (!step) return (
    <div className="wm-result rad-end wr-end">
      <b>{right} of {total - failed}</b>
      <span className="muted">{failed === total ? 'The strokes could not be loaded. Check your connection and try again.' : right === total - failed ? 'All from memory. 太棒了!' : 'The ones you missed come back first next time.'}</span>
      <div>{onAgain && <button className="btn primary" onClick={onAgain}>Practice 5 more</button>}<button className={`btn ${onAgain ? 'soft' : 'primary'}`} onClick={onClose}>{back}</button></div>
    </div>
  )
  const { c, kind } = step, w = wordFor(c, words), hide = kind === 'memory' && !res
  return (
    <div className="wr">
      <div className="ch-top"><button className="btn soft small" onClick={onClose}>✕ Stop</button><span className="muted small">{i + 1} of {steps.length}</span></div>
      {step.retry && <div className="retry-tag">↺ One more try at this one</div>}
      <h2>{kind === 'trace' ? 'Trace it' : 'Now from memory'}</h2>
      <div className="wr-word" data-no-lookup={hide || undefined}>
        <span className="wm-zh">{hide ? blank(w.h, c) : [...w.h].map((x, k) => (x === c ? <b key={k}>{x}</b> : x))}</span>
        <span className="wm-py">{w.p}</span>
        <button className="btn soft small" onClick={() => speak(w.h)} aria-label="Play the word">🔊</button>
        <span className="wr-en">{w.e}</span>
      </div>
      <Pad key={step.key} c={c} kind={kind} done={!!res} onFinish={finish} onSkip={drop} />
      {res && (
        <div className={`rad-fb ${res.ok ? 'ok' : 'bad'}`} role="status">
          <p><b>{kind === 'trace' ? 'That’s it.' : !res.ok ? 'Not yet. You’ll get another go at the end.' : res.mistakes ? 'Good, nearly perfect.' : 'Perfect!'}</b> {w.h} {w.p}: {w.e}</p>
          <button ref={cont} className="btn primary" onClick={() => move(i + 1)}>Continue</button>
        </div>
      )}
    </div>
  )
}

// One character on the grid. trace: the strokes are shown first, then traced over an outline. memory: an empty grid.
const DARK = { strokeColor: '#f2efe9', outlineColor: '#45423f', drawingColor: '#e8833a', highlightColor: '#6ea8ff', highlightCompleteColor: '#2bb98b' }
const LIGHT = { strokeColor: '#1d1b19', outlineColor: '#dcd5c8', drawingColor: '#e04f3c', highlightColor: '#2d8fd5', highlightCompleteColor: '#0f7654' }
async function loadStrokes(c) {
  const r = await fetch(strokesUrl(c))
  if (!r.ok) throw new Error(`strokes: ${r.status}`)
  return r.json()
}
function Pad({ c, kind, done, onFinish, onSkip }) {
  const box = useRef(null), pad = useRef({})
  const [phase, setPhase] = useState('load') // load | watch | write | shown | error
  const [slip, setSlip] = useState(0) // strokes drawn wrong so far
  const [tries, setTries] = useState(0)
  const cb = useRef(); cb.current = onFinish

  useEffect(() => {
    let live = true
    const p = pad.current = { helped: false, mistakes: 0, strokes: 0 }
    setPhase('load')
    loadStrokes(c).then(data => {
      if (!live) return
      const size = box.current.clientWidth, dark = document.documentElement.dataset.theme === 'dark'
      p.strokes = data.strokes.length
      p.writer = HanziWriter.create(box.current, c, {
        width: size, height: size, padding: size * 0.07, charDataLoader: () => data,
        showCharacter: false, showOutline: kind === 'trace', ...(dark ? DARK : LIGHT),
        drawingWidth: 26, strokeAnimationSpeed: 1.4, delayBetweenStrokes: 160,
      })
      p.write = () => {
        setPhase('write')
        p.writer.quiz({
          showHintAfterMisses: 3,
          onMistake: s => { p.mistakes = s.totalMistakes; if (s.mistakesOnStroke >= 3) p.helped = true; if (live) setSlip(s.totalMistakes) },
          onComplete: s => { if (live) cb.current(p.strokes, s.totalMistakes, p.helped) },
        })
      }
      p.watch = then => {
        setPhase(then ? 'shown' : 'watch')
        p.writer.animateCharacter({ onComplete: r => { if (live && !r?.canceled) (then || p.write)() } })
      }
      kind === 'trace' ? p.watch() : p.write()
    }).catch(() => { if (live) setPhase('error') })
    return () => { live = false; p.writer?.cancelQuiz(); p.writer?.pauseAnimation(); box.current?.querySelector('svg:not(.wr-lines)')?.remove() }
  }, [c, kind, tries])

  const p = pad.current
  const giveUp = () => { p.writer.cancelQuiz(); p.watch(() => cb.current(p.strokes, p.mistakes, true, true)) }
  return (
    <>
      <div className="wr-pad" ref={box} data-phase={done ? 'done' : phase} data-no-lookup role="img" aria-label={kind === 'trace' ? `Trace ${c}` : 'Write the missing character'}
        onPointerDown={() => { if (phase === 'watch') p.write() }}>
        <svg className="wr-lines" viewBox="0 0 100 100" aria-hidden="true"><path d="M50 0V100M0 50H100M0 0L100 100M100 0L0 100" /></svg>
      </div>
      {!done && (
        <div className="wr-tools">
          <span className="muted small" role="status">{{
            load: 'Loading…', error: 'The strokes could not be loaded.', shown: 'Watch how it goes.',
            watch: 'Watch, or touch the grid to start.', write: slip ? `${slip} ${slip === 1 ? 'slip' : 'slips'}. Three on one stroke and it lights up.` : kind === 'trace' ? 'Follow the outline, stroke by stroke.' : 'Any speed. Stroke order counts.',
          }[phase]}</span>
          {phase === 'write' && kind === 'trace' && <button className="btn soft small" onClick={() => p.watch()}>▶ Watch again</button>}
          {phase === 'write' && kind === 'memory' && <button className="btn soft small" onClick={giveUp}>I don’t know</button>}
          {phase === 'error' && <><button className="btn soft small" onClick={() => setTries(n => n + 1)}>Try again</button><button className="btn soft small" onClick={onSkip}>Skip it</button></>}
        </div>
      )}
    </>
  )
}
