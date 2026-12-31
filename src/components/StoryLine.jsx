import { useMemo } from 'react'
import { SPEAKERS } from '../data/index'
import { lineWords } from '../lib/dict'
import { speak } from '../lib/speech'

const AVATAR_COLORS = ['#e8833a', '#2d8fd5', '#16a085', '#d6468a', '#5b5bd6', '#c99a2e', '#e04f3c']
const avatarColor = name => AVATAR_COLORS[[...name].reduce((a, c) => a + c.charCodeAt(0), 0) % AVATAR_COLORS.length]
export const sideOf = (story, name) => ([...new Set(story.items.filter(i => i.s).map(i => i.s))].indexOf(name) % 2 === 0 ? 'left' : 'right')

// One line of a story as a speech bubble. dict: whether the dictionary is in memory, so words outside the course are grouped too.
export default function StoryLine({ it, side, voice, py, showEn, dict }) {
  const words = useMemo(() => lineWords(it.zh, it.py), [it, dict])
  return (
    <div className={`story-line ${side}`}>
      <div className="avatar" style={{ background: avatarColor(it.s) }} title={`${it.s} · ${SPEAKERS[it.s] || ''}`}>{[...it.s].slice(-1)[0]}</div>
      <div className="bubble-wrap">
        <div className="speaker-name">{it.s} <small>{SPEAKERS[it.s]}</small></div>
        <div className="bubble">
          <div className="line-zh">
            {words.map((w, k) => (w.han
              ? <span key={k} className={`zw ${w.course ? 'course' : ''}`} onClick={() => speak(w.t)}>{w.t}</span>
              : <span key={k}>{w.t}</span>))}
          </div>
          {py && <div className="line-py">{it.py}</div>}
          {showEn ? <div className="line-en">{it.en}</div>
            : <details className="line-en"><summary>translate</summary>{it.en}</details>}
          <button className="play" onClick={() => speak(it.zh, 0.9, voice)} title="Play">🔊</button>
        </div>
      </div>
    </div>
  )
}
