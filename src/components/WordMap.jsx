import { useEffect, useLayoutEffect, useMemo, useRef, useState } from 'react'
import { WORD_BY_ID } from '../data/index'
import { MAPS, hasMap, judge, meaningOf, sides, wordsOf } from '../lib/wordmap'
import { dictLoaded, loadDict, lookup } from '../lib/dict'
import { speak } from '../lib/speech'
import { sfx } from '../lib/sfx'
import { confetti } from '../lib/confetti'
import { BackGuard } from '../lib/nav'
import { examplesOf } from '../lib/examples'
import { DUNNO, RIGHT, WRONG, answered } from '../lib/answers'
import MissedCards from './MissedCards'

const COLORS = ['#e8833a', '#2d8fd5', '#16a085', '#d6468a', '#5b5bd6', '#e04f3c']
const colorOf = c => COLORS[c.charCodeAt(0) % COLORS.length]
const gloss = c => meaningOf(c) || lookup(c)?.readings[0]?.e.split(';')[0] || ''

export default function WordMap({ scores, inReview, onAddReview, onDone, onOpen, onReviewed }) {
  const [trail, setTrail] = useState([]) // characters visited, newest last: hopping from map to map, and back
  const [mode, setMode] = useState('study')
  const [q, setQ] = useState('')
  const [, ready] = useState(false) // meanings of the characters without a hand-written one come from the dictionary
  useEffect(() => { loadDict().then(ready) }, [])
  const c = trail[trail.length - 1]
  const go = next => { setTrail(next); setMode('study'); onOpen(next.length > 0); window.scrollTo(0, 0) }

  if (c) {
    return (
      <div className="wm" style={{ '--accent': colorOf(c) }}>
        <BackGuard onBack={() => go([])} />
        <div className="ch-top">
          <button className="btn soft small" onClick={() => go(trail.slice(0, -1))}>‹ {trail.length > 1 ? trail[trail.length - 2] : 'All maps'}</button>
          <div className="seg">
            <button className={mode === 'study' ? 'active' : ''} onClick={() => setMode('study')}>Study</button>
            <button className={mode === 'test' ? 'active' : ''} onClick={() => setMode('test')}>Test</button>
          </div>
        </div>
        {mode === 'study'
          ? <Study key={c} c={c} inReview={inReview} onAddReview={onAddReview} onHop={x => go([...trail, x])} onTest={() => setMode('test')} />
          : <Test key={c} c={c} best={scores[c]?.n || 0} onDone={onDone} onReviewed={onReviewed} onStudy={() => setMode('study')} />}
      </div>
    )
  }

  const s = q.trim().toLowerCase()
  const list = MAPS.filter(x => !s || s.includes(x) || gloss(x).toLowerCase().includes(s))
  const tried = MAPS.filter(x => scores[x]).length
  return (
    <>
      <div className="page-head">
        <h1>Word map</h1>
        <p className="muted">Pick one character and see the words it makes. Then test yourself: how many can you name?{tried > 0 && ` · ${tried} of ${MAPS.length} tested`}</p>
      </div>
      <input className="text-in search" placeholder="Find a character: 理, 学生, water…" value={q} onChange={e => setQ(e.target.value)} />
      {!list.length && <div className="panel empty muted">{/[\u3400-\u9fff]/.test(s) ? 'No map for that one yet. Tap the character anywhere in the app for its meaning.' : 'Nothing matches.'}</div>}
      <div className="ch-grid">
        {list.map(x => (
          <button key={x} className="ch-card" style={{ '--accent': colorOf(x) }} onClick={() => go([x])}>
            <span className="ch-zh">{x}</span>
            <span className="ch-en">{gloss(x)}</span>
            <small>{scores[x] ? `Best ${scores[x].n} of ${wordsOf(x).length}` : `${wordsOf(x).length} words`}</small>
          </button>
        ))}
      </div>
    </>
  )
}

// The map itself: the character in the middle, words on both sides, a line to each.
function Web({ c, words, node }) {
  const box = useRef(null)
  const [lines, setLines] = useState([])
  const [left, right] = useMemo(() => sides(c, words), [c])
  useLayoutEffect(() => {
    const el = box.current
    const draw = () => {
      const o = el.getBoundingClientRect(), hub = el.querySelector('.wm-hub').getBoundingClientRect()
      const y0 = hub.top + hub.height / 2 - o.top
      setLines([...el.querySelectorAll('.wm-node')].map(n => {
        const r = n.getBoundingClientRect(), isLeft = !!n.closest('.wm-left')
        const x1 = (isLeft ? r.right : r.left) - o.left, x0 = (isLeft ? hub.left : hub.right) - o.left, y1 = r.top + r.height / 2 - o.top, mid = (x0 + x1) / 2
        return `M${x0},${y0} C${mid},${y0} ${mid},${y1} ${x1},${y1}`
      }))
    }
    draw()
    const ro = new ResizeObserver(draw)
    ro.observe(el)
    return () => ro.disconnect()
  }, [c])
  const py = lookup(c)?.readings[0]?.p
  return (
    <div className="wm-web" ref={box}>
      <svg aria-hidden="true">{lines.map((d, k) => <path key={k} d={d} />)}</svg>
      <div className="wm-col wm-left">{left.map(node)}</div>
      <button className="wm-hub" onClick={() => speak(c)} aria-label={`Play ${c}`}><span>{c}</span>{py && <small>{py}</small>}</button>
      <div className="wm-col wm-right">{right.map(node)}</div>
    </div>
  )
}
const Hanzi = ({ h, c }) => <span className="wm-zh">{[...h].map((x, k) => (x === c ? <b key={k}>{x}</b> : x))}</span>

function Study({ c, inReview, onAddReview, onHop, onTest }) {
  const words = wordsOf(c)
  const [pick, setPick] = useState(null)
  const hops = pick ? [...new Set(pick.h)].filter(x => x !== c && hasMap(x)) : []
  return (
    <>
      <p className="muted wm-lead"><b>{words.length} words with {c}</b>{gloss(c) && ` (${gloss(c)})`}. Tap one to hear it.</p>
      <Web c={c} words={words} node={w => (
        <button key={w.h} className={`wm-node ${pick?.h === w.h ? 'on' : ''}`} aria-pressed={pick?.h === w.h} onClick={() => { setPick(w); speak(w.h) }}>
          <Hanzi h={w.h} c={c} /><span className="wm-py">{w.p}</span><span className="wm-en">{w.e}</span>
        </button>
      )} />
      <div className="wm-dock">
        {pick ? <>
          <div className="wm-dock-word">
            <span className="wm-zh">{pick.h}</span><span className="wm-py">{pick.p}</span><span>{pick.e}</span>
          </div>
          {examplesOf(pick.h).map(x => (
            <button key={x.zh} className="wm-eg" onClick={() => speak(x.zh, 0.9)} title="Play the sentence">
              <span className="wm-eg-zh">{x.zh.split(pick.h).flatMap((part, k) => (k ? [<b key={k}>{pick.h}</b>, part] : [part]))}</span>
              <span className="wm-py">{x.py}</span><span className="wm-en">{x.en}</span>
            </button>
          ))}
          <div className="wm-dock-btns">
            <button className="btn soft small" onClick={() => speak(pick.h, 0.6)} title="Play slowly" aria-label="Play slowly">🐢</button>
            {inReview(pick.h) ? <span className="wm-added">✓ In review</span>
              : <button className="btn soft small" onClick={() => onAddReview({ t: pick.h, p: pick.p, e: pick.e })}>+ Review</button>}
            {hops.map(x => <button key={x} className="btn soft small" onClick={() => onHop(x)}>{x} map ›</button>)}
          </div>
        </> : <button className="btn primary wide" onClick={onTest}>Test me: how many can I name?</button>}
      </div>
    </>
  )
}

const SAY = {
  empty: () => 'Type a word in Chinese characters.',
  missing: (w, c) => `${w} doesn’t have ${c} in it.`,
  again: w => `You already have ${w}.`,
  bonus: w => `${w} is a real word too! It isn’t on this map, but it counts as a bonus.`,
  unknown: w => `${w} isn’t in the dictionary.`,
}
function Test({ c, best, onDone, onStudy, onReviewed }) {
  const words = wordsOf(c)
  const [found, setFound] = useState([]) // words named, bonus ones included
  const [text, setText] = useState('')
  const [say, setSay] = useState(null)
  const [hints, setHints] = useState(false)
  const [over, setOver] = useState(false)
  const input = useRef(null)
  useEffect(() => { loadDict(); input.current?.focus({ preventScroll: true }) }, [])
  const named = words.filter(w => found.includes(w.h)), bonus = found.filter(h => !words.some(w => w.h === h))

  function finish(all) {
    setOver(true)
    if (all.length) {
      const got = words.filter(w => all.includes(w.h)).length
      answered({ s: 'map', k: 'recall', q: c, o: got === words.length ? RIGHT : DUNNO, p: [got, words.length], w: words.map(w => (all.includes(w.h) ? '' : '-') + w.h) })
    }
    if (all.length) onDone(c, all.filter(h => words.some(w => w.h === h)).length, words.length, all.length)
    if (all.length >= words.length / 2) { sfx.complete(); confetti([colorOf(c), '#f5c542', '#ffffff', '#16a085']) }
  }
  function submit(e) {
    e.preventDefault()
    const { w, r } = judge(c, text, found, x => !!lookup(x))
    if (r === 'new' || r === 'bonus') {
      const all = [...found, w]
      setFound(all); setText(''); sfx.correct(); speak(w)
      setSay(r === 'bonus' ? { ok: true, t: SAY.bonus(w) } : { ok: true, t: `${w}: ${words.find(x => x.h === w).e}` })
      if (words.every(x => all.includes(x.h))) finish(all)
    } else { setSay({ ok: false, t: SAY[r](w, c) }); if (r === 'missing' || (r === 'unknown' && dictLoaded())) answered({ s: 'map', k: 'recall', v: r, q: c, o: WRONG, c: w, n: true }); // kept, but only the finished test counts
      if (r === 'again') setText('') }
  }
  const again = () => { setFound([]); setSay(null); setOver(false); setText(''); setTimeout(() => input.current?.focus(), 0) }

  return (
    <>
      {over ? (
        <div className="wm-result">
          <b>{named.length} of {words.length}</b>
          <span className="muted">{named.length > best && best > 0 ? 'A new best! ' : ''}{bonus.length > 0 && `Plus ${bonus.length} bonus: ${bonus.join('、')}. `}{named.length < words.length ? 'The ones you missed are filled in below.' : 'Every single one. 太棒了!'}</span>
          <div><MissedCards title={`${c} · words you missed`} onReviewed={onReviewed}
            items={words.filter(w => !found.includes(w.h)).map(w => ({ key: w.h, kind: 'word', word: WORD_BY_ID[w.h] || w }))} />
            <button className="btn soft small" onClick={again}>Try again</button><button className="btn soft small" onClick={onStudy}>Study the map</button></div>
        </div>
      ) : (
        <form className="wm-form" onSubmit={submit}>
          <label htmlFor="wm-in">How many words with <b>{c}</b> can you name?</label>
          <div className="wm-row">
            {/* Enter that picks a character on a Chinese keyboard never reaches the form, so it can't submit half a word. */}
            <input id="wm-in" ref={input} className="text-in zh-in" value={text} onChange={e => setText(e.target.value)} placeholder={`…${c}…`}
              autoCapitalize="off" autoCorrect="off" autoComplete="off" spellCheck={false} enterKeyHint="go"
              onKeyDown={e => { if (e.key === 'Enter' && (e.nativeEvent.isComposing || e.keyCode === 229)) e.preventDefault() }} />
            <button className="btn primary" disabled={!text.trim()}>Add</button>
          </div>
          <div className={`wm-say ${say ? (say.ok ? 'ok' : 'no') : ''}`} role="status">{say?.t || (best ? `Your best is ${best}.` : 'Use your Chinese (pinyin) keyboard.')}</div>
          <div className="wm-row wm-tools">
            <span><b>{named.length}</b> of {words.length}{bonus.length > 0 && ` + ${bonus.length} bonus`}</span>
            <button type="button" className={`chip small ${hints ? 'active' : ''}`} aria-pressed={hints} onClick={() => setHints(h => !h)}>English hints</button>
            <button type="button" className="chip small" onClick={() => finish(found)}>I’m done</button>
          </div>
        </form>
      )}
      <Web c={c} words={words} node={w => {
        const got = found.includes(w.h)
        if (!got && !over) return <div key={w.h} className="wm-node todo"><span className="wm-zh">{'？'.repeat(w.h.length)}</span>{hints && <span className="wm-en">{w.e}</span>}</div>
        return (
          <button key={w.h} className={`wm-node ${got ? 'got' : 'missed'}`} onClick={() => speak(w.h)}>
            <Hanzi h={w.h} c={c} /><span className="wm-py">{w.p}</span><span className="wm-en">{w.e}</span>
          </button>
        )
      }} />
    </>
  )
}
