// 汉字 Characters: the word map (one character, every word it makes), the radicals (the parts that hint at meaning) and
// writing by hand.
import { useState } from 'react'
import WordMap from './WordMap'
import Radicals from './Radicals'
import Writing from './Writing'
import './characters.css'

export default function Characters({ state, inReview, onAddReview, onMapDone, onRadicals, onRadicalsDone, onWrite, onWriteDone, onReviewed }) {
  const [tab, setTab] = useState('map')
  const [open, setOpen] = useState(false) // a map, a radical or a quiz fills the page: hide the title and tabs
  return (
    <div className="characters page">
      {!open && <>
        <div className="seg words-view">
          <button className={tab === 'map' ? 'active' : ''} onClick={() => setTab('map')}>网 Word map</button>
          <button className={tab === 'radicals' ? 'active' : ''} onClick={() => setTab('radicals')}>部首 Radicals</button>
          <button className={tab === 'writing' ? 'active' : ''} onClick={() => setTab('writing')}>写 Writing</button>
        </div>
      </>}
      {tab === 'writing' && <Writing state={state} onAnswer={onWrite} onDone={onWriteDone} onOpen={setOpen} />}
      {tab === 'map' && <WordMap scores={state.maps || {}} inReview={inReview} onAddReview={onAddReview} onDone={onMapDone} onReviewed={onReviewed} onOpen={setOpen} />}
      {tab === 'radicals' && <Radicals known={state.radicals || {}} onAnswer={onRadicals} onDone={onRadicalsDone} onReviewed={onReviewed} onOpen={setOpen} />}
    </div>
  )
}
