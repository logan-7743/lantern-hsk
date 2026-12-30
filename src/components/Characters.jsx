// 汉字 Characters: the word map (one character, every word it makes) and the radicals (the parts that hint at meaning).
import { useState } from 'react'
import WordMap from './WordMap'
import Radicals from './Radicals'
import './characters.css'

export default function Characters({ state, inReview, onAddReview, onMapDone, onRadicals, onRadicalsDone }) {
  const [tab, setTab] = useState('map')
  const [open, setOpen] = useState(false) // a map, a radical or a quiz fills the page: hide the title and tabs
  return (
    <div className="characters page">
      {!open && <>
        <div className="seg words-view">
          <button className={tab === 'map' ? 'active' : ''} onClick={() => setTab('map')}>网 Word map</button>
          <button className={tab === 'radicals' ? 'active' : ''} onClick={() => setTab('radicals')}>部首 Radicals</button>
        </div>
      </>}
      {tab === 'map'
        ? <WordMap scores={state.maps || {}} inReview={inReview} onAddReview={onAddReview} onDone={onMapDone} onOpen={setOpen} />
        : <Radicals known={state.radicals || {}} onAnswer={onRadicals} onDone={onRadicalsDone} onOpen={setOpen} />}
    </div>
  )
}
