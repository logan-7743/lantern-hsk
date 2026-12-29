import { FIRST_CHATS } from '../data/scenarios'
import './chat.css'

// The first thing a new account sees: one question, then straight into a short graded text conversation
// (FIRST_CHATS in data/scenarios.js). App.jsx decides who is new.
export const isNew = s => !s.welcome && !s.xp && !s.sessions?.length && !s.chats?.length && !s.feedback?.length && !s.decks?.length
  && ![s.completed, s.words, s.stories, s.placement].some(x => Object.keys(x || {}).length)

export default function Welcome({ onPick, onSkip }) {
  return (
    <div className="welcome">
      <div className="welcome-in">
        <span className="seal">灯</span>
        <h1>Someone is about to text you in Chinese</h1>
        <p>Reply in Chinese and get graded on it. It takes about three minutes. How is your Chinese right now?</p>
        {FIRST_CHATS.map(f => (
          <button key={f.pick} className="welcome-pick" onClick={() => onPick(f)}>
            <span className="chat-avatar">{f.zh}</span>
            <span><b>{f.label}</b><small>{f.hint}</small></span>
          </button>
        ))}
        <small className="muted">Lantern’s lessons start around HSK 3 (roughly 300 words). Your messages are sent to an AI that plays the other person, so leave out personal details.</small>
        <button className="link-btn" onClick={onSkip}>Skip, just show me the app</button>
      </div>
    </div>
  )
}

// Shown for the moment it takes to find out whether this account already has progress in the cloud.
export const Opening = () => <div className="welcome" aria-busy="true"><span className="seal">灯</span></div>
