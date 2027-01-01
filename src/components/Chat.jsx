import { useEffect, useRef, useState } from 'react'
import { SCENARIOS, CHANNELS, REGISTERS } from '../data/scenarios'
import { TRACK_BY_ID } from '../data/index'
import { speak } from '../lib/speech'
import { syncKey } from '../lib/sync'
import { sfx } from '../lib/sfx'
import { confetti } from '../lib/confetti'
import { WRONG } from '../lib/answers'
import './chat.css'

// Texting simulator. You are dropped into a situation (ask your boss for a day off on WeChat, deal with a courier
// by text, email a client) and write your side in Chinese. The AI plays the other person, then grades you on four
// things: handling the situation, vocabulary, grammar, and register (did the tone fit the person and the channel).
// Server side: api/chat.js. Situations: src/data/scenarios.js.

const sleep = ms => new Promise(r => setTimeout(r, ms))
// A short "busy" answer (the AI's per-minute limit) is waited out and retried, so a quick back-and-forth
// just looks like the other person taking a moment to type.
async function ask(action, payload, tries = 5) {
  const key = syncKey() // localhost dev authorizes with the sync key; the hosted site uses the sign-in cookie
  const res = await fetch('/api/chat', {
    method: 'POST',
    headers: { 'content-type': 'application/json', ...(key ? { authorization: `Bearer ${key}` } : {}) },
    body: JSON.stringify({ action, ...payload }),
  }).catch(() => null)
  if (!res) throw new Error('Couldn’t reach the AI. Check your connection and try again.')
  if (res.status === 429) {
    const wait = (await res.json().catch(() => ({}))).retryAfter ?? 999
    if (wait <= 60 && tries > 1) { await sleep(wait * 1000); return ask(action, payload, tries - 1) }
    throw new Error('That’s a lot of messages. Give it a few minutes.')
  }
  if (res.status === 402) throw new Error((await res.json().catch(() => ({}))).message || 'This month’s AI allowance is used up.')
  if (res.status === 401) throw new Error('Signed out. Reload the page and sign in again.')
  if (!res.ok) throw new Error('Couldn’t reach the AI. Check your connection and try again.')
  return res.json()
}

const SCORE_KEYS = [['task', 'Handling it', '事'], ['vocab', 'Vocabulary', '词'], ['grammar', 'Grammar', '法'], ['register', 'Tone & register', '气']]
const tone = n => (n >= 85 ? 'great' : n >= 70 ? 'good' : n >= 50 ? 'mid' : 'low')
export const chatXp = overall => 10 + Math.round(overall / 5)

// ---------- situation picker ----------
export function ChatList({ state, onOpen }) {
  const [channel, setChannel] = useState('all')
  const [inventing, setInventing] = useState(false)
  const [error, setError] = useState(null)
  const done = state.chats || []
  const best = id => done.filter(c => c.sid === id).reduce((m, c) => Math.max(m, c.overall), -1)
  const list = SCENARIOS.filter(s => channel === 'all' || s.channel === channel)

  function random() {
    const fresh = list.filter(s => best(s.id) < 0)
    const pool = fresh.length ? fresh : list
    onOpen(pool[Math.floor(Math.random() * pool.length)])
  }
  // A brand-new situation written by the AI, so the library never runs out.
  async function invent() {
    setInventing(true); setError(null)
    const ch = channel === 'all' ? ['wechat', 'wechat', 'sms', 'email'][Math.floor(Math.random() * 4)] : channel
    const reg = Object.keys(REGISTERS)[Math.floor(Math.random() * 4)]
    const register = ch === 'email' && (reg === 'casual' || reg === 'intimate') ? 'formal' : ch === 'sms' && reg === 'intimate' ? 'polite' : reg
    try {
      const s = await ask('scenario', { scenario: { channel: ch, register }, avoid: [...SCENARIOS.map(x => x.title), ...done.slice(-10).map(c => c.title)].join('; ').slice(0, 580) })
      onOpen({
        id: `ai-${Date.now().toString(36)}`, custom: true, channel: ch, register, level: 4,
        title: s.title, who: s.who, role: s.role, me: s.me, brief: s.brief, goals: s.goals, subject: s.subject || undefined,
        opener: s.opener ? [s.opener, s.openerEn] : undefined,
      })
    } catch (e) { setError(e.message) } finally { setInventing(false) }
  }

  const recent = done.slice(-5).reverse()
  return (
    <div className="page chat-page">
      <div className="page-head">
        <h1>Texting <span className="muted">聊</span></h1>
        <p className="muted">Get dropped into a situation and text your way through it in Chinese. You’re graded on how you handled it, your vocabulary, your grammar, and whether your tone fit the person: a boss is not a girlfriend, and an email is not a WeChat message.</p>
      </div>
      <div className="chat-bar">
        <div className="seg">
          <button className={channel === 'all' ? 'active' : ''} onClick={() => setChannel('all')}>All</button>
          {Object.entries(CHANNELS).map(([id, c]) => (
            <button key={id} className={channel === id ? 'active' : ''} onClick={() => setChannel(id)}>{c.icon} {c.label}</button>
          ))}
        </div>
        <div className="chat-bar-btns">
          <button className="btn primary small" onClick={random}>🎲 Random situation</button>
          <button className="btn soft small" onClick={invent} disabled={inventing}>{inventing ? 'Thinking one up…' : '✨ Invent a new one'}</button>
        </div>
      </div>
      {error && <div className="panel chat-error">{error}</div>}
      <div className="chat-grid">
        {list.map(s => {
          const b = best(s.id)
          return (
            <button key={s.id} className="chat-card" style={{ '--accent': TRACK_BY_ID[s.track]?.color }} onClick={() => onOpen(s)}>
              <span className="chat-card-top">
                <span className="chat-avatar">{[...s.who][0]}</span>
                <span className="chat-card-who"><b>{s.who}</b><small>{s.role}</small></span>
                {b >= 0 && <span className={`chat-best ${tone(b)}`}>{b}</span>}
              </span>
              <span className="chat-card-title">{s.title}</span>
              <span className="chat-tags">
                <span className="chat-tag">{CHANNELS[s.channel].icon} {CHANNELS[s.channel].label}</span>
                <span className={`chat-tag reg ${s.register}`}>{REGISTERS[s.register].label} · {REGISTERS[s.register].zh}</span>
                <span className="chat-tag">{s.opener ? 'they start' : 'you start'}</span>
              </span>
            </button>
          )
        })}
      </div>
      {recent.length > 0 && (
        <div className="panel chat-recent">
          <b className="card-title">Recent conversations</b>
          {recent.map(c => (
            <div key={c.id} className="chat-recent-row">
              <span className={`chat-best ${tone(c.overall)}`}>{c.overall}</span>
              <span className="chat-recent-main"><b>{c.title}</b>
                <small className="muted">{new Date(c.t).toLocaleDateString(undefined, { month: 'short', day: 'numeric' })} · {CHANNELS[c.channel]?.label} · handling {c.scores.task} · vocab {c.scores.vocab} · grammar {c.scores.grammar} · tone {c.scores.register}</small>
              </span>
            </div>
          ))}
        </div>
      )}
    </div>
  )
}

// ---------- one conversation ----------
// onNext (first conversation only): what to do after the grade, 'lesson' | 'placement' | 'home'.
export function ChatSession({ scenario: sc, onQuit, onCost, onDone, onNext }) {
  const email = sc.channel === 'email'
  const [messages, setMessages] = useState(() => (sc.opener ? [{ from: 'them', text: sc.opener[0], en: sc.opener[1] }] : []))
  const [draft, setDraft] = useState('')
  const [busy, setBusy] = useState(null) // 'reply' | 'hint' | 'grade'
  const [error, setError] = useState(null)
  const [wrapped, setWrapped] = useState(false) // the other person has closed the conversation
  const [hint, setHint] = useState(null)
  const [showZh, setShowZh] = useState(false)
  const [open, setOpen] = useState({}) // which of their messages show the translation
  const [brief, setBrief] = useState(true)
  const [report, setReport] = useState(null)
  const threadRef = useRef(), inputRef = useRef(), startedAt = useRef(Date.now())
  const mine = messages.filter(m => m.from === 'me').length
  useEffect(() => { onCost?.(mine && !report ? { ask: true } : null) }, [mine > 0, !!report])
  const payload = { scenario: { ...sc, opener: undefined, starters: undefined } }
  // A unit's texting step brings the words it wants used: each is ticked once it is in something you sent.
  const sent = messages.filter(m => m.from === 'me').map(m => m.text).join('\n')
  const used = (sc.words || []).filter(w => sent.includes(w))

  useEffect(() => { threadRef.current?.scrollTo({ top: 1e9, behavior: 'smooth' }) }, [messages, busy, hint, wrapped])
  // Phones: size the screen to what is left above the keyboard, so the composer is never covered.
  useEffect(() => {
    const vv = window.visualViewport
    if (!vv) return
    const root = document.documentElement
    const upd = () => { root.style.setProperty('--chat-h', `${Math.round(vv.height)}px`); root.style.setProperty('--chat-top', `${Math.round(vv.offsetTop)}px`) }
    vv.addEventListener('resize', upd); vv.addEventListener('scroll', upd); upd()
    return () => { vv.removeEventListener('resize', upd); vv.removeEventListener('scroll', upd); root.style.removeProperty('--chat-h'); root.style.removeProperty('--chat-top') }
  }, [])

  async function send() {
    const text = draft.trim()
    if (!text || busy) return
    const next = [...messages, { from: 'me', text }]
    setMessages(next); setDraft(''); setHint(null); setShowZh(false); setError(null); setBrief(false); setBusy('reply'); sfx.tap()
    try {
      const r = await ask('reply', { ...payload, messages: next })
      setMessages(m => [...m, { from: 'them', text: r.reply, en: r.en }])
      if (r.done || (sc.short && mine >= 2)) setWrapped(true) // “mine” does not count this message yet
    } catch (e) { setError(e.message) } finally { setBusy(null) }
  }
  async function retryReply() {
    setError(null); setBusy('reply')
    try {
      const r = await ask('reply', { ...payload, messages })
      setMessages(m => [...m, { from: 'them', text: r.reply, en: r.en }])
      if (r.done || (sc.short && mine >= 3)) setWrapped(true)
    } catch (e) { setError(e.message) } finally { setBusy(null) }
  }
  async function getHint() {
    if (busy) return
    setBusy('hint'); setError(null)
    try { setHint(await ask('hint', { ...payload, messages })); setShowZh(false) } catch (e) { setError(e.message) } finally { setBusy(null) }
  }
  async function grade() {
    if (busy || !mine) return
    setBusy('grade'); setError(null)
    try {
      const g = await ask('grade', { ...payload, messages })
      setReport(g)
      if (g.overall >= 70) { sfx.complete(); confetti() }
      onDone({
        id: `${sc.id}-${Date.now().toString(36)}`, t: Date.now(), sid: sc.id, title: sc.title, channel: sc.channel, register: sc.register,
        ...(sc.words ? { words: [used.length, sc.words.length] } : {}),
        overall: g.overall, scores: Object.fromEntries(SCORE_KEYS.map(([k]) => [k, g.scores[k].score])), n: mine, dur: Date.now() - startedAt.current,
        fixes: (g.corrections || []).filter(c => c.yours && c.better).map(c => ({ s: 'chat', k: 'text', q: c.better, a: c.why, o: WRONG, c: c.yours, l: sc.level })),
      })
    } catch (e) { setError(e.message) } finally { setBusy(null) }
  }

  const waitingForReply = messages[messages.length - 1]?.from === 'me' && !busy
  const head = (
    <header className="chat-top">
      <button className="icon-btn" onClick={onQuit} title="Leave" aria-label="Leave">✕</button>
      <span className="chat-avatar">{[...sc.who][0]}</span>
      <span className="chat-top-who"><b>{sc.who}</b><small>{sc.role}</small></span>
      <span className="chat-tag ch">{CHANNELS[sc.channel].icon} {CHANNELS[sc.channel].zh}</span>
    </header>
  )

  if (report) return <div className={`chat-session ${sc.channel}`}>{head}<Report sc={sc} g={report} messages={messages} used={used} onQuit={onQuit} onNext={onNext} /></div>

  return (
    <div className={`chat-session ${sc.channel}`}>
      {head}
      <div className="chat-thread" ref={threadRef}>
        <div className={`chat-brief ${brief ? '' : 'shut'}`}>
          <button className="chat-brief-head" onClick={() => setBrief(b => !b)} aria-expanded={brief}>
            <b>{sc.title}</b>
            <span className={`chat-tag reg ${sc.register}`}>{REGISTERS[sc.register].label} · {REGISTERS[sc.register].zh}</span>
            <i>{brief ? '▾' : '▸'}</i>
          </button>
          {brief && <>
            <p>{sc.brief}</p>
            <ol>{sc.goals.map((g, k) => <li key={k}>{g}</li>)}</ol>
            <small className="muted">You are {sc.me}. Tone: {REGISTERS[sc.register].hint}. {sc.opener ? '' : 'You write first.'}</small>
          </>}
        </div>
        {sc.words?.length > 0 && (
          <div className="chat-words" aria-label="Words to use">
            <small className="muted">Use these: {used.length} of {sc.words.length}</small>
            {sc.words.map(w => <button key={w} className={used.includes(w) ? 'used' : ''} onClick={() => speak(w)}>{used.includes(w) ? '✓ ' : ''}{w}</button>)}
          </div>
        )}
        {email && sc.subject && <div className="chat-subject"><small>主题</small> {sc.subject}</div>}
        {messages.map((m, k) => (
          <div key={k} className={`chat-row ${m.from}`}>
            {m.from === 'them' && !email && <span className="chat-avatar sm">{[...sc.who][0]}</span>}
            <div className="chat-bubble-wrap">
              {email && <small className="chat-from">{m.from === 'me' ? '我' : sc.who}</small>}
              <div className="chat-bubble">
                <span className="chat-text">{m.text}</span>
                {m.from === 'them' && open[k] && <span className="chat-en">{m.en}</span>}
              </div>
              {m.from === 'them' && (
                <span className="chat-msg-tools">
                  <button onClick={() => speak(m.text)} aria-label="Hear it">🔊</button>
                  <button onClick={() => setOpen(o => ({ ...o, [k]: !o[k] }))}>{open[k] ? 'hide English' : 'English'}</button>
                </span>
              )}
            </div>
          </div>
        ))}
        {sc.short && !mine && !busy && (
          <div className="chat-starters">
            {sc.starters && <small className="muted">Write your own reply, or tap one to start:</small>}
            {sc.starters?.map(([zh, py, en]) => (
              <button key={zh} onClick={() => { setDraft(zh); inputRef.current?.focus() }}><b>{zh}</b><span>{py}</span><small>{en}</small></button>
            ))}
            <small className="muted">No Chinese keyboard? Pinyin works too. Stuck? Tap 💡 below.</small>
          </div>
        )}
        {busy === 'reply' && <div className="chat-row them">{!email && <span className="chat-avatar sm">{[...sc.who][0]}</span>}<div className="chat-bubble typing"><i /><i /><i /></div></div>}
        {wrapped && <div className="chat-note">{sc.short ? 'Nicely done. Tap “Finish & grade” to see how you did.' : 'The conversation has wrapped up. Get your grade, or keep going if you have more to say.'}</div>}
        {error && <div className="chat-note bad">{error} {waitingForReply && <button className="link-btn" onClick={retryReply}>Try again</button>}</div>}
        {hint && (
          <div className="chat-hint">
            <b>💡 {hint.tip}</b>
            <span>{hint.en}</span>
            {showZh ? <span className="zh">{hint.zh}</span> : <button className="link-btn" onClick={() => setShowZh(true)}>Show it in Chinese</button>}
          </div>
        )}
      </div>
      <footer className="chat-compose">
        <div className="chat-compose-tools">
          <button className="chat-tool" onClick={getHint} disabled={!!busy}>{busy === 'hint' ? '…' : '💡 Stuck?'}</button>
          <span className="muted small">{mine ? `${mine} sent` : sc.opener ? 'Your reply' : 'You start'}</span>
          <button className={`chat-tool grade ${wrapped ? 'ready' : ''}`} onClick={grade} disabled={!!busy || !mine}>{busy === 'grade' ? 'Grading…' : '✓ Finish & grade'}</button>
        </div>
        <div className="chat-compose-row">
          <textarea ref={inputRef} className="text-in zh-in chat-in" rows={email ? 5 : 1} value={draft} disabled={busy === 'grade'}
            autoCapitalize="off" autoCorrect="off" autoComplete="off" spellCheck={false} enterKeyHint={email ? 'enter' : 'send'}
            placeholder={email ? 'Write the whole email: greeting, body, closing…' : 'Type in Chinese…'}
            onChange={e => { setDraft(e.target.value); if (!email) { e.target.style.height = 'auto'; e.target.style.height = `${Math.min(140, e.target.scrollHeight)}px` } }}
            onKeyDown={e => {
              if (e.nativeEvent.isComposing || e.keyCode === 229) return // Enter that confirms a Chinese IME candidate
              if (e.key === 'Enter' && (email ? e.metaKey || e.ctrlKey : !e.shiftKey)) { e.preventDefault(); send(); e.target.style.height = '' }
            }} />
          <button className="btn primary chat-send" disabled={!draft.trim() || !!busy} onMouseDown={e => e.preventDefault()}
            onClick={() => { send(); if (inputRef.current) inputRef.current.style.height = '' }}>{email ? 'Send' : '发送'}</button>
        </div>
      </footer>
    </div>
  )
}

function Report({ sc, g, messages, used = [], onQuit, onNext }) {
  const [showThread, setShowThread] = useState(false)
  return (
    <div className="chat-thread chat-report">
      <div className="chat-report-head">
        <div className={`chat-overall ${tone(g.overall)}`}><b>{g.overall}</b><small>/100</small></div>
        <div><h2>{sc.title}</h2><p>{g.summary}</p><span className="chat-xp">+{chatXp(g.overall)} XP</span></div>
      </div>
      <div className="chat-scores">
        {SCORE_KEYS.map(([k, label, zh]) => (
          <div key={k} className="chat-score">
            <div className="chat-score-top"><span className="nav-zh">{zh}</span><b>{label}</b><span className={`chat-best ${tone(g.scores[k].score)}`}>{g.scores[k].score}</span></div>
            <div className="score-bar"><i style={{ width: `${g.scores[k].score}%` }} /></div>
            <p>{g.scores[k].note}</p>
          </div>
        ))}
      </div>
      <div className="panel chat-goals">
        <b className="card-title">Your goals</b>
        {(g.goals?.length ? g.goals : sc.goals.map(goal => ({ goal, met: false }))).map((x, k) => (
          <div key={k} className={`chat-goal ${x.met ? 'met' : ''}`}><span>{x.met ? '✓' : '✕'}</span>{x.goal}</div>
        ))}
      </div>
      {sc.words?.length > 0 && (
        <div className="panel chat-goals">
          <b className="card-title">Words from the unit · {used.length} of {sc.words.length} used</b>
          <div className="chat-words in-report">{sc.words.map(w => <button key={w} className={used.includes(w) ? 'used' : ''} onClick={() => speak(w)}>{used.includes(w) ? '✓ ' : ''}{w}</button>)}</div>
        </div>
      )}
      {g.corrections?.length > 0 && (
        <div className="panel">
          <b className="card-title">Say it better</b>
          {g.corrections.map((c, k) => (
            <div key={k} className="chat-fix">
              <span className="chat-fix-yours">{c.yours}</span>
              <button className="chat-fix-better" onClick={() => speak(c.better)} title="Hear it">{c.better} <small>🔊</small></button>
              <span className="muted small">{c.why}</span>
            </div>
          ))}
        </div>
      )}
      {g.highlights?.length > 0 && (
        <div className="panel">
          <b className="card-title">What worked</b>
          <ul className="chat-good">{g.highlights.map((h, k) => <li key={k}>{h}</li>)}</ul>
        </div>
      )}
      <button className="link-btn chat-show-thread" onClick={() => setShowThread(s => !s)}>{showThread ? 'Hide the conversation' : 'Read the conversation again'}</button>
      {showThread && messages.map((m, k) => (
        <div key={k} className={`chat-row ${m.from}`}><div className="chat-bubble-wrap"><div className="chat-bubble"><span className="chat-text">{m.text}</span>{m.en && <span className="chat-en">{m.en}</span>}</div></div></div>
      ))}
      {onNext ? (
        <div className="panel chat-next">
          <b>That’s how Lantern works: use your Chinese, then see what to fix.</b>
          {sc.after === 'placement' ? <>
            <p>Next, a 5-minute test finds your level, so lessons start in the right place.</p>
            <button className="btn primary wide" onClick={() => onNext('placement')}>Find my level →</button>
            <button className="btn soft wide" onClick={() => onNext('lesson')}>Skip the test and start a lesson</button>
          </> : <>
            <p>Next, a short lesson on ordering food, at HSK 3. It takes about 5 minutes.</p>
            <button className="btn primary wide" onClick={() => onNext('lesson')}>Start my first lesson →</button>
          </>}
          <button className="link-btn" onClick={() => onNext('home')}>Look around on my own</button>
        </div>
      ) : <button className="btn primary wide" onClick={onQuit}>Done</button>}
    </div>
  )
}
