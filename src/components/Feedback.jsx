import { useEffect, useRef, useState } from 'react'

// Notes about the app: ideas, bugs, content that's off. Saved with the learner's progress and synced;
// scripts/feedback.mjs prints everyone's open notes.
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
export function FeedbackSheet({ where, onSave, onClose, openNotes = 0, onList }) {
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
          <b>Leave a note</b>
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
          <button className="btn primary small" disabled={!text.trim()} onClick={save}>Send note</button>
        </div>
        {onList && <button className="link-btn fb-mine" onClick={onList}>See your notes{openNotes > 0 && ` (${openNotes} open)`}</button>}
      </div>
    </div>
  )
}

export function FeedbackPage({ notes = [], onNew, onUpdate }) {
  const [show, setShow] = useState('all')
  const live = notes.filter(n => !n.deleted)
  const open = live.filter(n => !n.done)
  const done = live.filter(n => n.done)
  const list = show === 'open' ? open : show === 'done' ? done : [...open, ...done]
  const touch = (n, patch) => onUpdate({ ...n, ...patch, u: Date.now() })
  return (
    <div className="page feedback-page">
      <div className="page-head">
        <h1>Feedback <span className="muted">记</span></h1>
        <p className="muted">Found a mistake, or want something added? Leave a note here, or tap ✎ during a lesson, story or chat. The person who builds Lantern reads them and marks them done once they are dealt with.</p>
      </div>
      <div className="fb-bar">
        <div className="seg">
          {[['all', `All (${live.length})`], ['open', `Open (${open.length})`], ['done', `Done (${done.length})`]].map(([v, l]) => (
            <button key={v} className={show === v ? 'active' : ''} onClick={() => setShow(v)}>{l}</button>
          ))}
        </div>
        <button className="btn primary small" onClick={onNew}>✎ New note</button>
      </div>
      {!list.length && <div className="panel empty muted">{show === 'done' ? 'Nothing done yet.' : 'No open notes. Tap New note whenever something comes to mind.'}</div>}
      <div className="fb-list">
        {list.map(n => (
          <article key={n.id} className={`fb-note ${n.done ? 'done' : ''}`}>
            <span className="fb-kind" title={KIND[n.kind]?.label}>{KIND[n.kind]?.icon ?? '💬'}</span>
            <div className="fb-body">
              <p>{n.text}</p>
              <small className="muted">
                <b className={`fb-status ${n.done ? 'done' : ''}`}>{n.done ? '✓ Done' : 'Open'}</b>{' · '}
                {new Date(n.t).toLocaleString(undefined, { month: 'short', day: 'numeric', hour: 'numeric', minute: '2-digit' })}
                {' · '}{n.device === 'phone' ? '📱' : n.device === 'tablet' ? '📲' : '💻'}{n.where ? ` · ${n.where}` : ''}
              </small>
            </div>
            <div className="fb-actions">
              <button className="btn soft small" onClick={() => touch(n, { done: !n.done })}>{n.done ? 'Reopen' : 'Mark done'}</button>
              <button className="icon-btn" title="Delete" aria-label="Delete note" onClick={() => confirm('Delete this note?') && touch(n, { deleted: true })}>🗑</button>
            </div>
          </article>
        ))}
      </div>
    </div>
  )
}
