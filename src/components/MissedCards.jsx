import { useState } from 'react'
import Flashcards from './Flashcards'

// After a test on the Characters page: flash cards of what you missed, straight away. Practice only, so the review
// schedule is left alone: getting a word right a minute after seeing the answer says little about next week.
export default function MissedCards({ items, title, onReviewed }) {
  const [open, setOpen] = useState(false)
  if (!items.length) return null
  return (
    <>
      <button className="btn primary" onClick={() => setOpen(true)}>Flash cards: the {items.length} you missed</button>
      {open && <Flashcards practice items={items} title={title} onFinish={onReviewed} onClose={() => setOpen(false)} />}
    </>
  )
}
