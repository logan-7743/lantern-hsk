import { useEffect, useRef, useState } from 'react'
import RADICALS from '../data/radicals'
import { buildRadicalQuiz, isKnown } from '../lib/radicals'
import { speak } from '../lib/speech'
import { sfx } from '../lib/sfx'
import { confetti } from '../lib/confetti'
import { BackGuard } from '../lib/nav'
import { DUNNO, RIGHT, WRONG, answered } from '../lib/answers'
import MissedCards from './MissedCards'

export default function Radicals({ known, onAnswer, onDone, onOpen, onReviewed }) {
  const [at, setAt] = useState(null) // index of the open radical
  const [quiz, setQuiz] = useState(null)
  const show = i => { setAt(i); setQuiz(null); onOpen(i != null); window.scrollTo(0, 0) }
  const start = only => { setQuiz(buildRadicalQuiz(known, 10, only)); onOpen(true); window.scrollTo(0, 0) }
  const count = RADICALS.filter(r => isKnown(known[r.id])).length

  if (quiz) return <><BackGuard onBack={() => show(null)} /><Quiz key={quiz[0].key + quiz.length} items={quiz} onAnswer={onAnswer} onDone={onDone} onReviewed={onReviewed} onClose={() => show(null)} onAgain={() => start()} /></>
  if (at != null) {
    const r = RADICALS[at]
    return (
      <div className="rad">
        <BackGuard onBack={() => show(null)} />
        <div className="ch-top">
          <button className="btn soft small" onClick={() => show(null)}>‹ All radicals</button>
          <span className="muted small">{at + 1} of {RADICALS.length}{isKnown(known[r.id]) && ' · ✓ known'}</span>
        </div>
        <div className="rad-card card">
          <div className="rad-big">{r.r}</div>
          <div>
            <h1>{r.en}</h1>
            <p className="rad-name"><button className="link-btn" onClick={() => speak(r.name)}>🔊 {r.name}</button>{r.full !== r.r && <span className="muted small"> from {r.full}</span>}</p>
            <p>{r.hint}</p>
          </div>
        </div>
        <h3 className="rad-h">Spot it in these</h3>
        <div className="ch-grid">
          {r.ex.map(([zh, py, en]) => (
            <button key={zh} className="ch-card" onClick={() => speak(zh)}>
              <span className="ch-zh">{zh}</span><span className="wm-py">{py}</span><span className="ch-en">{en}</span>
            </button>
          ))}
        </div>
        <div className="rad-nav">
          <button className="btn soft" onClick={() => show(at ? at - 1 : null)}>‹ {at ? 'Back one' : 'All radicals'}</button>
          {at + 1 < RADICALS.length ? <button className="btn primary" onClick={() => show(at + 1)}>Next: {RADICALS[at + 1].r}</button>
            : <button className="btn primary" onClick={() => start()}>Quiz me</button>}
        </div>
      </div>
    )
  }
  return (
    <>
      <div className="page-head words-head-row">
        <div>
          <h1>Radicals</h1>
          <p className="muted">The part of a character that hints at its meaning. Know these {RADICALS.length} and new characters stop looking random.{count > 0 && ` · ${count} known`}</p>
        </div>
        <button className="btn primary" onClick={() => start()}>Quiz me</button>
      </div>
      <div className="ch-grid">
        {RADICALS.map((r, i) => (
          <button key={r.id} className={`ch-card ${isKnown(known[r.id]) ? 'known' : ''}`} onClick={() => show(i)}>
            <span className="ch-zh">{r.r}</span><span className="ch-en">{r.en}</span>
            <small>{isKnown(known[r.id]) ? '✓ known' : r.ex.slice(0, 3).map(x => x[0]).join(' ')}</small>
          </button>
        ))}
      </div>
    </>
  )
}

function Quiz({ items, onAnswer, onDone, onClose, onAgain, onReviewed }) {
  const [queue, setQueue] = useState(items)
  const [i, setI] = useState(0)
  const [sel, setSel] = useState(null)
  const [right, setRight] = useState(0)
  const x = queue[i]
  const next = useRef(null)
  useEffect(() => { if (sel != null) next.current?.focus({ preventScroll: true }) }, [sel])

  // k: the option tapped, or -1 for "I don’t know", which counts as a miss.
  function pick(k) {
    if (sel != null) return
    setSel(k)
    const ok = k === x.answer
    ok ? sfx.correct() : sfx.wrong()
    if (x.kind === 'char') speak(x.ex[0])
    const name = o => o && [o.zh, o.en].filter(Boolean).join(' ')
    answered({ s: 'radical', k: 'radical', v: x.kind, q: x.kind === 'char' ? x.ex[0] : x.r.r, a: name(x.options[x.answer]), o: ok ? RIGHT : k < 0 ? DUNNO : WRONG, c: name(x.options[k]), n: x.retry })
    if (x.retry) return // the second look is practice; the first answer is the one that counts
    onAnswer(x.r.id, ok)
    if (ok) setRight(n => n + 1)
    else setQueue(all => [...all, { ...x, key: x.key + 'r', retry: true }])
  }
  function go() {
    setSel(null)
    if (i + 1 === queue.length) { onDone(right, items.length); sfx.complete(); if (right >= items.length * 0.8) confetti() }
    setI(i + 1)
    window.scrollTo(0, 0)
  }
  if (!x) return (
    <div className="wm-result rad-end">
      <b>{right} of {items.length}</b><span className="muted">{right === items.length ? 'Perfect. 太棒了!' : 'The ones you missed come up first next time.'}</span>
      <div><MissedCards title="Radicals you missed" onReviewed={onReviewed}
        items={queue.filter(q => q.retry).map(({ r }) => ({ key: r.id, kind: 'card', front: r.r, back: r.en, note: `${r.name} · ${r.hint}` }))} />
        <button className={`btn ${right === items.length ? 'primary' : 'soft'}`} onClick={onAgain}>Another round</button><button className="btn soft" onClick={onClose}>Back to radicals</button></div>
    </div>
  )
  const eg = x.r.ex.slice(0, 3).map(e => e[0]).join('、')
  return (
    <div className="rad-quiz">
      <div className="ch-top"><button className="btn soft small" onClick={onClose}>✕ Stop</button><span className="muted small">{i + 1} of {queue.length}</span></div>
      {x.retry && <div className="retry-tag">↺ One more try at this one</div>}
      {x.kind === 'meaning' && <><h2>What does this radical mean?</h2><div className="rad-big">{x.r.r}</div><p className="muted">as in {eg}</p></>}
      {x.kind === 'shape' && <><h2>Which radical means</h2><div className="prompt-en">“{x.r.en}”</div></>}
      {x.kind === 'char' && <><h2>Which is the radical of this character?</h2><div className="rad-big" data-no-lookup>{x.ex[0]}</div><p className="muted">{x.ex[1]} · {x.ex[2]}</p></>}
      <div className={`options ${x.kind === 'meaning' ? 'list' : 'grid'}`}>
        {x.options.map((o, k) => (
          <button key={k} className={`option ${sel == null ? '' : k === x.answer ? 'right' : k === sel ? 'wrong' : 'dim'}`} disabled={sel != null} onClick={() => pick(k)}>
            {o.zh ? <span className="opt-zh rad-opt">{o.zh}{sel != null && <small>{o.en}</small>}</span> : o.en}
          </button>
        ))}
      </div>
      {sel == null && <button className="btn soft idk" onClick={() => pick(-1)}>I don’t know</button>}
      {sel != null && (
        <div className={`rad-fb ${sel === x.answer ? 'ok' : 'bad'}`} role="status">
          <p><b>{x.r.r} {x.r.name}: {x.r.en}.</b> {x.r.hint}</p>
          <button ref={next} className="btn primary" onClick={go}>Continue</button>
        </div>
      )}
    </div>
  )
}
