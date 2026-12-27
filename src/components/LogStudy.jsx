import { useState } from 'react'
import Modal from './Modal'

// Log Chinese practice done outside the app, so it counts toward XP, the daily goal and the streak.
export const LOG_TYPES = [
  { id: 'watch', icon: '🎬', label: 'Watched a show or video', rate: 2 },
  { id: 'listen', icon: '🎧', label: 'Podcast or audio', rate: 2 },
  { id: 'talk', icon: '🗣️', label: 'Conversation or tutor', rate: 3 },
  { id: 'read', icon: '📖', label: 'Reading', rate: 2 },
  { id: 'write', icon: '✍️', label: 'Writing or texting', rate: 3 },
  { id: 'class', icon: '📚', label: 'Class or textbook', rate: 2 },
]
const MINUTES = [5, 10, 15, 20, 30, 45, 60, 90]

export default function LogStudy({ preset = {}, onLog, onClose }) {
  const [type, setType] = useState(preset.type || 'watch')
  const [mins, setMins] = useState(preset.mins || 15)
  const [custom, setCustom] = useState('')
  const [note, setNote] = useState(preset.note || '')
  const t = LOG_TYPES.find(x => x.id === type)
  const minutes = Math.min(180, Math.max(1, Number(custom) || mins))
  const xp = minutes * t.rate
  const submit = () => {
    onLog(xp, { kind: 'log', label: `${t.icon} ${t.label}${note.trim() ? ` · ${note.trim()}` : ''}`, dur: minutes * 60000, ref: preset.ref })
    onClose()
  }
  return (
    <Modal onClose={onClose}>
      <div className="log">
        <h3>Log study</h3>
        <p className="muted small">Anything in Chinese counts. You earn XP for the time you spent.</p>
        <div className="log-types">
          {LOG_TYPES.map(x => (
            <button key={x.id} className={`log-type ${type === x.id ? 'active' : ''}`} onClick={() => setType(x.id)}>
              <span className="log-icon">{x.icon}</span><span>{x.label}</span><small>{x.rate} XP/min</small>
            </button>
          ))}
        </div>
        <div className="log-label">How long?</div>
        <div className="chips">
          {MINUTES.map(m => (
            <button key={m} className={`chip small ${!custom && mins === m ? 'active' : ''}`} onClick={() => { setMins(m); setCustom('') }}>{m} min</button>
          ))}
          <input className="text-in log-custom" inputMode="numeric" placeholder="other" value={custom}
            onChange={e => setCustom(e.target.value.replace(/\D/g, '').slice(0, 3))} />
        </div>
        <input className="text-in" placeholder="What was it? (optional) e.g. 漫长的季节 ep. 3, call with Wei" value={note} onChange={e => setNote(e.target.value)} />
        <div className="log-foot">
          <span className="muted small">{minutes} min × {t.rate} XP</span>
          <button className="btn primary" onClick={submit}>Log it · +{xp} XP</button>
        </div>
      </div>
    </Modal>
  )
}
