import { useEffect, useRef, useState } from 'react'

// Notes to self about the app: ideas, bugs, content that's off. Saved with the progress and synced,
// so a note jotted on the phone shows up on the laptop (and Claude can read them from the database).
export const KINDS = [
  ['idea', '💡', 'Idea'],
  ['bug', '🐞', 'Bug'],
  ['content', '📝', 'Content'],
  ['love', '❤️', 'Love it'],
]
const KIND = Object.fromEntries(KINDS.map(([id, icon, label]) => [id, { icon, label }]))
const device = () => (/iPhone|Android.+Mobile/.test(navigator.userAgent) ? 'phone' : /iPad|Android/.test(navigator.userAgent) ? 'tablet' : 'computer')
const uid = () => Date.now().toString(36) + Math.random().toString(36).slice(2, 7)

export function newNote(text, kind, where) {
  const t = Date.now()
  return { id: uid(), t, u: t, text: text.trim(), kind, where, device: device(), done: false }
}

// The quick-capture sheet. `where` describes what was on screen ("Lesson · Tidying Up · Mixed").
export function FeedbackSheet({ where, onSave, onClose }) {
  const [text, setText] = useState('')
  const [kind, setKind] = useState('idea')
  const ref = useRef()
  useEffect(() => { setTimeout(() => ref.current?.focus(), 60) }, [])
  const save = () => { if (text.trim()) { onSave(newNote(text, kind, where)); onClose() } }
  return (
    <div className="fb-backdrop" onClick={onClose}>
      <div className="fb-sheet" onClick={e => e.stopPropagation()} role="dialog" aria-label="Leave a note"
        // Keep typing here from driving the lesson / flashcards / player shortcuts underneath.
        onKeyDown={e => { e.stopPropagation(); if (e.key === 'Escape') onClose() }}>
        <div className="fb-grab" />
        <div className="fb-head">
          <b>Note for later</b>
          <button className="icon-btn" onClick={onClose} aria-label="Close">✕</button>
        </div>
        <div className="fb-kinds">
          {KINDS.map(([id, icon, label]) => (
            <button key={id} className={`chip ${kind === id ? 'active' : ''}`} onClick={() => setKind(id)}>{icon} {label}</button>
          ))}
        </div>
        <textarea ref={ref} className="text-in fb-text" rows={4} value={text} onChange={e => setText(e.target.value)}
          placeholder="What would make this better? Anything that felt off?"
          onKeyDown={e => (e.metaKey || e.ctrlKey) && e.key === 'Enter' && save()} />
        <div className="fb-foot">
          <span className="muted small fb-where">📍 {where}</span>
          <button className="btn primary small" disabled={!text.trim()} onClick={save}>Save note</button>
        </div>
      </div>
    </div>
  )
}

export function FeedbackPage({ notes = [], onNew, onUpdate }) {
  const [show, setShow] = useState('open')
  const live = notes.filter(n => !n.deleted)
  const open = live.filter(n => !n.done)
  const list = show === 'open' ? open : show === 'done' ? live.filter(n => n.done) : live
  const touch = (n, patch) => onUpdate({ ...n, ...patch, u: Date.now() })
  return (
    <div className="page feedback-page">
      <div className="page-head">
        <h1>Feedback <span className="muted">记</span></h1>
        <p className="muted">Notes on what you want from Lantern. Jot them anywhere with the ✎ button; ask Claude to read them and build what's on the list.</p>
      </div>
      <div className="fb-bar">
        <div className="seg">
          {[['open', `Open (${open.length})`], ['done', 'Done'], ['all', 'All']].map(([v, l]) => (
            <button key={v} className={show === v ? 'active' : ''} onClick={() => setShow(v)}>{l}</button>
          ))}
        </div>
        <button className="btn primary small" onClick={onNew}>✎ New note</button>
      </div>
      {!list.length && <div className="panel empty muted">{show === 'open' ? 'No open notes. Tap ✎ whenever something comes to mind.' : 'Nothing here yet.'}</div>}
      <div className="fb-list">
        {list.map(n => (
          <article key={n.id} className={`fb-note ${n.done ? 'done' : ''}`}>
            <span className="fb-kind" title={KIND[n.kind]?.label}>{KIND[n.kind]?.icon ?? '💬'}</span>
            <div className="fb-body">
              <p>{n.text}</p>
              <small className="muted">
                {new Date(n.t).toLocaleString(undefined, { month: 'short', day: 'numeric', hour: 'numeric', minute: '2-digit' })}
                {' · '}{n.device === 'phone' ? '📱' : n.device === 'tablet' ? '📲' : '💻'}{n.where ? ` · ${n.where}` : ''}
              </small>
            </div>
            <div className="fb-actions">
              <button className="btn soft small" onClick={() => touch(n, { done: !n.done })}>{n.done ? 'Reopen' : '✓ Done'}</button>
              <button className="icon-btn" title="Delete" onClick={() => confirm('Delete this note?') && touch(n, { deleted: true })}>🗑</button>
            </div>
          </article>
        ))}
      </div>
    </div>
  )
}
