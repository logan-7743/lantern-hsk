// Look up any Chinese on screen. Mounted once (App.jsx); nothing else in the app has to opt in.
//   · tap a character in ordinary text                    → the word it belongs to: pinyin, meaning, ▶, + Review
//   · tap a character inside [data-lookup]               → the same, even when it sits on a card that does something when tapped
//   · press and hold a character on a button, tile, card  → the same (a plain tap still does what the button does)
// The word is found by reading the text under the finger, so new screens get this without any extra code.
// Places with their own word pop-up (smart subtitles) and text fields are left alone.
import { useEffect, useLayoutEffect, useRef, useState } from 'react'
import { HAN, dictLoaded, loadDict, lookup, wordAt } from '../lib/dict'
import { speak } from '../lib/speech'
import { LOOKUP, answered } from '../lib/answers'
import './lookup.css'

const SKIP = '.ss, .zl-pop, input, textarea, select, [contenteditable="true"], [data-no-lookup]'
const PRESSABLE = 'button, a, label, summary, [role="button"]'
const TAPPABLE = '[data-lookup]'
const HOLD_MS = 450

// Is the point inside character i of this text node?
function charBox(node, i, x, y) {
  if (i < 0 || i >= node.data.length || !HAN.test(node.data[i])) return null
  const r = document.createRange()
  r.setStart(node, i); r.setEnd(node, i + 1)
  for (const b of r.getClientRects()) if (x >= b.left - 1 && x <= b.right + 1 && y >= b.top - 1 && y <= b.bottom + 1) return b
  return null
}
// The Chinese character under a point: { node, i, box } or null.
function charAtPoint(x, y, target) {
  let node, off
  if (document.caretPositionFromPoint) { const p = document.caretPositionFromPoint(x, y); node = p?.offsetNode; off = p?.offset }
  else if (document.caretRangeFromPoint) { const r = document.caretRangeFromPoint(x, y); node = r?.startContainer; off = r?.startOffset }
  if (node?.nodeType === 3) for (const i of [off, off - 1]) { const box = charBox(node, i, x, y); if (box) return { node, i, box } }
  // The caret API gives nothing for unselectable text (buttons on iOS): measure the characters of what was pressed.
  if (!target || target.textContent.length > 600) return null
  const walk = document.createTreeWalker(target, NodeFilter.SHOW_TEXT)
  for (let n = walk.nextNode(); n; n = walk.nextNode()) {
    if (!HAN.test(n.data)) continue
    for (let i = 0; i < n.data.length; i++) { const box = charBox(n, i, x, y); if (box) return { node: n, i, box } }
  }
  return null
}

export default function Lookup({ inReview, onAdd }) {
  const [pop, setPop] = useState(null) // { text, i, box: { left, right, top, bottom }, sub?: a single character picked inside the word }
  const [, setReady] = useState(dictLoaded())
  const el = useRef(null)
  const openNow = useRef(false); openNow.current = !!pop
  const [place, setPlace] = useState(null)

  useEffect(() => {
    let hold = null, swallow = false, down = null, closing = false
    const open = (x, y, target) => {
      const hit = charAtPoint(x, y, target)
      if (!hit) return false
      const b = hit.box
      setPop({ text: hit.node.data, i: hit.i, el: hit.node.parentElement?.closest('.zw'), box: { left: b.left, right: b.right, top: b.top, bottom: b.bottom } })
      loadDict().then(() => setReady(true))
      return true
    }
    const usable = t => t?.closest && !t.closest(SKIP)
    const click = e => {
      if (swallow) { swallow = false; e.preventDefault(); e.stopPropagation(); return } // the click that ends a press-and-hold
      if (e.button || !usable(e.target)) return
      const btn = e.target.closest(PRESSABLE), inside = e.target.closest(TAPPABLE)
      if (btn && inside && btn.contains(inside)) { e.preventDefault(); e.stopPropagation() } // a near miss does not press the card either
      else if (btn) {
        if (closing && btn.querySelector(TAPPABLE)) { e.preventDefault(); e.stopPropagation() } // this tap only put the pop-up away
        return
      }
      if (String(getSelection?.() || '')) return // dragging to select text is not a look-up
      open(e.clientX, e.clientY, e.target)
    }
    const cancel = () => { clearTimeout(hold); hold = null }
    const pdown = e => {
      cancel()
      closing = openNow.current
      if (e.button || !usable(e.target)) return
      const btn = e.target.closest(PRESSABLE)
      if (!btn || !HAN.test(btn.textContent)) return
      down = { x: e.clientX, y: e.clientY }
      hold = setTimeout(() => {
        hold = null
        if (!open(down.x, down.y, btn)) return
        swallow = true
        setTimeout(() => { swallow = false }, 1500)
        navigator.vibrate?.(8)
      }, HOLD_MS)
    }
    const pmove = e => { if (hold && down && Math.hypot(e.clientX - down.x, e.clientY - down.y) > 8) cancel() }
    // Capture phase: a look-up still works on screens that stop clicks from bubbling (sheets, modals).
    document.addEventListener('click', click, true)
    document.addEventListener('pointerdown', pdown, true)
    document.addEventListener('pointermove', pmove, true)
    document.addEventListener('pointerup', cancel, true)
    document.addEventListener('pointercancel', cancel, true)
    return () => {
      cancel()
      document.removeEventListener('click', click, true)
      document.removeEventListener('pointerdown', pdown, true)
      document.removeEventListener('pointermove', pmove, true)
      document.removeEventListener('pointerup', cancel, true)
      document.removeEventListener('pointercancel', cancel, true)
    }
  }, [])

  // Close on Escape, a tap elsewhere, or when the page scrolls the word away.
  useEffect(() => {
    if (!pop) return
    const close = () => setPop(null)
    const key = e => { if (e.key === 'Escape') { e.stopImmediatePropagation(); e.preventDefault(); close() } }
    const down = e => { if (!e.target.closest?.('.zl-pop')) close() }
    const scroll = e => { if (!e.target.closest?.('.zl-pop')) close() }
    window.addEventListener('keydown', key, true)
    document.addEventListener('pointerdown', down, true)
    window.addEventListener('scroll', scroll, true)
    window.addEventListener('resize', close)
    return () => {
      window.removeEventListener('keydown', key, true)
      document.removeEventListener('pointerdown', down, true)
      window.removeEventListener('scroll', scroll, true)
      window.removeEventListener('resize', close)
    }
  }, [pop])

  // Text that is already split into words (story lines) marks each one with .zw: keep that word lit while its pop-up is open.
  useEffect(() => {
    const word = pop?.el
    word?.classList.add('on')
    return () => word?.classList.remove('on')
  }, [pop?.el])

  const found = pop && (pop.el ? { w: pop.text } : wordAt(pop.text, pop.i))
  const w = pop?.sub || found?.w
  const entry = w && lookup(w)
  const main = entry?.readings[0]

  // Looking a word up says it was not known at that moment. Counted once per pop-up, and never as a mistake.
  const known = dictLoaded()
  useEffect(() => { if (w && main && known && !entry.name) answered({ s: 'look', k: 'read', q: w, o: LOOKUP }) }, [pop?.box, w, known])

  // Sit above the word, or below it when there is no room; never off the side of the screen.
  useLayoutEffect(() => {
    if (!pop || !el.current) return setPlace(null)
    const h = el.current.offsetHeight, wd = el.current.offsetWidth, vw = innerWidth, vh = innerHeight
    const cx = (pop.box.left + pop.box.right) / 2
    const left = Math.max(8, Math.min(vw - wd - 8, cx - wd / 2))
    const above = pop.box.top - h - 10
    const top = above >= 8 ? above : Math.min(vh - h - 8, pop.box.bottom + 10)
    setPlace({ left, top: Math.max(8, top), arrow: Math.max(18, Math.min(wd - 18, cx - left)), below: above < 8 })
  }, [pop, w, entry?.readings.length, main?.e])

  if (!pop || !w) return null
  const loading = !dictLoaded() && !entry
  const parts = !pop.sub && w.length > 1 ? [...w] : []
  const has = inReview?.(w)
  const around = (pop.el?.parentElement.textContent || pop.text).trim() // the sentence it came from goes on the review card
  const line = around.length > w.length && around.length <= 60 ? around : undefined

  return (
    <div ref={el} className={`zl-pop ${place?.below ? 'below' : ''}`} role="dialog" aria-label={`${w}: ${main?.e || ''}`}
      style={place ? { left: place.left, top: place.top, '--arrow': `${place.arrow}px` } : { left: 0, top: 0, visibility: 'hidden' }}>
      <button className="zl-x" onClick={() => setPop(null)} aria-label="Close">✕</button>
      <div className="zl-head">
        <span className="zl-zh">{w}</span>
        {main && <span className="zl-py">{main.p}</span>}
      </div>
      {main ? <div className="zl-en">{main.e}</div>
        : <div className="zl-en zl-dim">{loading ? 'Looking it up…' : 'Not in the dictionary'}</div>}
      {entry?.readings.slice(1, 4).map((r, k) => (
        <div key={k} className="zl-alt"><b>{r.p}</b> {r.e}</div>
      ))}
      {entry?.name && <div className="zl-tags"><span className="zl-tag">Name</span></div>}
      {entry?.course && <div className="zl-tags"><span className="zl-tag">In your course · HSK {entry.course.level}</span></div>}
      {parts.length > 0 && (
        <div className="zl-parts">
          {parts.map((c, k) => {
            const r = lookup(c)?.readings[0]
            return (
              <button key={k} className="zl-part" onClick={() => setPop(p => ({ ...p, sub: c }))}>
                <span className="zl-part-zh">{c}</span>
                <span className="zl-part-py">{r?.p}</span>
                <span className="zl-part-en">{r?.e}</span>
              </button>
            )
          })}
        </div>
      )}
      {pop.sub && found && <button className="zl-back" onClick={() => setPop(p => ({ ...p, sub: undefined }))}>‹ {found.w}</button>}
      <div className="zl-btns">
        <button className="zl-btn" onClick={() => speak(w, 0.85)}>▶ Play</button>
        {onAdd && !entry?.name && (has
          ? <span className="zl-btn done">✓ In review</span>
          : <button className="zl-btn add" disabled={!main} onClick={() => onAdd({ t: w, p: main.p, e: main.e }, line)}>+ Review</button>)}
      </div>
    </div>
  )
}
