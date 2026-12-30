import { useEffect, useRef } from 'react'

// Browser history for an app without a router. Each page has an address (#/review), and anything that covers the
// screen (a lesson, a video, flashcards) adds one entry, so Back closes it instead of leaving the site.
const viewIn = () => location.hash.match(/^#\/([a-z]+)$/)?.[1]
const stack = [] // the open covers, newest last: { onBack }
let ignore = 0 // popstate events caused by our own history.back()
let pending = null // a cover just closed; its entry is removed unless another cover opens straight away
let onView = () => {}

window.addEventListener('popstate', () => {
  if (ignore) { ignore--; return }
  const top = stack[stack.length - 1]
  if (!top) return onView(viewIn())
  // onBack returns false to stay (it is asking first, for example): put the entry back.
  if (top.onBack.current() === false) history.pushState({ cover: stack.length }, '', location.href)
  else top.popped = true
})

export const firstView = valid => (valid.includes(viewIn()) ? viewIn() : 'home')
// Listens for Back/Forward between pages.
export function useViewHistory(valid, setView) {
  useEffect(() => { onView = v => setView(valid.includes(v) ? v : 'home'); return () => { onView = () => {} } }, [])
}
export function goTo(view) {
  if (viewIn() === view) return
  // Leaving a cover for a page: the cover's own entry becomes the page.
  history[history.state?.cover ? 'replaceState' : 'pushState'](null, '', '#/' + view)
  window.scrollTo(0, 0)
}

// For anything that covers the screen. onBack closes it, or returns false to stay open.
export function useBack(onBack) {
  const ref = useRef(onBack); ref.current = onBack
  useEffect(() => {
    const me = { onBack: ref }
    stack.push(me)
    if (pending) { clearTimeout(pending); pending = null } // took over from the cover that just closed
    else history.pushState({ cover: stack.length }, '', location.href)
    return () => {
      stack.splice(stack.indexOf(me), 1)
      if (me.popped || !history.state?.cover) return
      pending = setTimeout(() => { pending = null; if (history.state?.cover) { ignore++; history.back() } }, 0)
    }
  }, [])
}
export const BackGuard = ({ onBack }) => { useBack(onBack); return null }

// "Leave this lesson?" Keys stop here so they don't also drive the lesson underneath.
export function LeaveDialog({ title, body, onStay, onLeave }) {
  const stay = useRef()
  useEffect(() => {
    stay.current?.focus()
    const h = e => { e.stopImmediatePropagation(); if (e.key === 'Escape') { e.preventDefault(); onStay() } }
    window.addEventListener('keydown', h, true)
    return () => window.removeEventListener('keydown', h, true)
  }, [])
  return (
    <div className="modal-backdrop leave-back" onClick={onStay}>
      <div className="modal leave" role="alertdialog" aria-modal="true" aria-labelledby="leave-t" aria-describedby="leave-b" onClick={e => e.stopPropagation()}>
        <h2 id="leave-t">{title}</h2>
        <p id="leave-b" className="muted">{body}</p>
        <button ref={stay} className="btn primary wide" onClick={onStay}>Keep going</button>
        <button className="btn soft wide" onClick={onLeave}>Leave</button>
      </div>
    </div>
  )
}
