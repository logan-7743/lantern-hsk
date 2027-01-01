// The "characters" step of a unit (Learn path): a close look at a few characters from the words just learned. For each one:
// its radical lit up in the character (and named, when it is one of the common ones), the words it makes, and then
// all of them written by hand, traced first and from memory after.
// Props: unit, chars, state, onQuit(), onWrite(c, ok), onDone(right, of), onMap() (open the Characters page)
import { useEffect, useRef, useState } from 'react'
import HanziWriter from 'hanzi-writer'
import RADICALS from '../data/radicals'
import { TRACK_BY_ID } from '../data/index'
import { hasMap, meaningOf, wordsOf } from '../lib/wordmap'
import { strokesUrl, wordFor, writingSteps } from '../lib/writing'
import { loadDict, lookup } from '../lib/dict'
import { speak } from '../lib/speech'
import { Session } from './Writing'
import './characters.css'

export const radicalOf = c => RADICALS.find(r => r.ex.some(e => e[0] === c)) || null
const gloss = c => meaningOf(c) || lookup(c)?.readings[0]?.e.split(';')[0] || ''

// The character drawn with its radical in the accent colour. Stroke files say which strokes are the radical.
function Parts({ c }) {
  const box = useRef(null)
  const [has, setHas] = useState(null) // whether the file marks a radical
  useEffect(() => {
    let live = true
    fetch(strokesUrl(c)).then(r => (r.ok ? r.json() : Promise.reject())).then(data => {
      if (!live || !box.current) return
      const dark = document.documentElement.dataset.theme === 'dark'
      const rad = data.radStrokes?.length > 0 && data.radStrokes.length < data.strokes.length
      HanziWriter.create(box.current, c, { width: 132, height: 132, padding: 8, charDataLoader: () => data, strokeColor: dark ? '#f2efe9' : '#1d1b19', radicalColor: rad ? '#e04f3c' : undefined })
      setHas(rad)
    }).catch(() => live && setHas(false))
    return () => { live = false; box.current?.replaceChildren() }
  }, [c])
  return <div className="uc-parts"><div ref={box} className="uc-draw" data-no-lookup role="img" aria-label={c}>{has === false && !box.current?.firstChild && <span className="uc-plain">{c}</span>}</div></div>
}

export default function UnitChars({ unit, chars, state, onQuit, onWrite, onDone, onMap }) {
  const [writing, setWriting] = useState(false)
  const [, ready] = useState(false)
  useEffect(() => { loadDict().then(ready) }, [])
  const words = state.words || {}
  if (writing) return (
    <div className="uc page" style={{ '--accent': TRACK_BY_ID[unit.track]?.color }}>
      <Session first={writingSteps(chars, state.writing, true)} words={words} onAnswer={onWrite} onDone={onDone} onClose={onQuit} back="Back to the path" />
    </div>
  )
  return (
    <div className="uc page" style={{ '--accent': TRACK_BY_ID[unit.track]?.color }}>
      <div className="ch-top"><button className="btn soft small" onClick={onQuit}>✕ Close</button><span className="muted small">{unit.title}</span></div>
      <div className="page-head">
        <h1>Characters in this unit</h1>
        <p className="muted">Look at how each one is built and what else it makes. Then write them.</p>
      </div>
      {chars.map(c => {
        const r = radicalOf(c), from = unit.words.find(([h]) => h.includes(c)), family = hasMap(c) ? wordsOf(c).filter(w => w.h !== from?.[0]).slice(0, 6) : []
        return (
          <section key={c} className="uc-card card">
            <Parts c={c} />
            <div className="uc-body">
              <h2><span className="uc-zh">{c}</span> <span className="muted">{gloss(c)}</span></h2>
              <p className="uc-from">From <button className="link-btn" onClick={() => speak(from[0])}>🔊 {from[0]}</button> <span className="muted">{from[1]} · {from[2]}</span></p>
              {r && <p className="uc-rad"><b className="uc-rad-zh">{r.r}</b> The red part is <b>{r.name}</b>, the <b>{r.en}</b> radical. {r.hint}</p>}
              {family.length > 0 && <>
                <div className="eyebrow">It also makes</div>
                <div className="uc-family">{family.map(w => <button key={w.h} className="uc-word" onClick={() => speak(w.h)}><b>{w.h}</b><span>{w.p}</span><small>{w.e}</small></button>)}</div>
              </>}
            </div>
          </section>
        )
      })}
      <button className="btn primary wide" onClick={() => { setWriting(true); window.scrollTo(0, 0) }}>写 Write {chars.length === 1 ? 'it' : `these ${chars.length}`} →</button>
      {onMap && <button className="btn soft wide" onClick={onMap}>Open the full word maps</button>}
    </div>
  )
}
