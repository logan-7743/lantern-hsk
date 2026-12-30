import { useEffect, useState } from 'react'
import { syncKey, setSyncKey, hosted, askSignOut, askSignOutEverywhere, whoAmI, deleteAccount } from '../lib/sync'
import { chineseVoices, studioClipCount, manifestReady, speak } from '../lib/speech'

function Seg({ value, options, onChange }) {
  return (
    <div className="seg">
      {options.map(([v, label]) => (
        <button key={String(v)} className={value === v ? 'active' : ''} onClick={() => onChange(v)}>{label}</button>
      ))}
    </div>
  )
}

const SYNC_LABEL = { off: 'Off', syncing: 'Syncing…', ok: 'Synced', offline: 'Offline', badkey: 'Wrong key', error: 'Error' }
function ago(t) {
  if (!t) return 'never'
  const m = Math.round((Date.now() - t) / 60000)
  return m < 1 ? 'just now' : m < 60 ? `${m} min ago` : m < 1440 ? `${Math.round(m / 60)} h ago` : new Date(t).toLocaleDateString()
}

export default function Settings({ state, setState, sync = {}, onSync, onReset }) {
  const [keyDraft, setKeyDraft] = useState('')
  const [confirm, setConfirm] = useState(false)
  const [voices, setVoices] = useState(chineseVoices())
  const [clips, setClips] = useState(studioClipCount())
  const [me, setMe] = useState(null)       // { email, owner } for the signed-in account
  const [del, setDel] = useState(null)     // deleting the account: { pw, err, busy }
  useEffect(() => { if (hosted()) whoAmI().then(setMe) }, [])
  async function removeAccount(e) {
    e.preventDefault()
    setDel(d => ({ ...d, busy: true, err: '' }))
    const err = await deleteAccount(del.pw, me?.hasPassword === false)
    if (err) setDel(d => ({ ...d, busy: false, err }))
  }
  useEffect(() => {
    manifestReady.then(() => setClips(studioClipCount()))
    const t = setTimeout(() => setVoices(chineseVoices()), 400)
    return () => clearTimeout(t)
  }, [])
  const s = state.settings
  const setS = patch => setState(x => ({ ...x, settings: { ...x.settings, ...patch } }))
  return (
    <div className="settings page">
      <div className="page-head"><h1>Settings</h1></div>
      <section className="panel settings-list">
        {hosted() ? (<>
          <Row title="Account & sync" desc={`Signed in${me?.email ? ` as ${me.email}` : ''}. Progress, decks and notes sync between your devices. Last synced ${ago(sync.at)}.${me?.ai ? ` AI grading used this month: $${me.ai.used.toFixed(2)} of $${me.ai.cap.toFixed(2)}${me.ai.firstDay ? ' (first-day limit)' : ''}.` : ''}`}>
            <div className="voice-pick account-row">
              <span className={`pill-status ${sync.status === 'ok' ? 'on' : ''}`}>{SYNC_LABEL[sync.status] ?? sync.status}</span>
              <button className="btn soft small" onClick={onSync}>Sync now</button>
              <button className="btn soft small" onClick={askSignOut}>Sign out</button>
              <button className="btn soft small" onClick={askSignOutEverywhere}>Sign out everywhere</button>
              {me && !me.owner && !del && <button className="btn soft small" onClick={() => setDel({ pw: '' })}>Delete account</button>}
              <a className="btn soft small" href="/privacy.html" target="_blank" rel="noreferrer">Privacy & credits</a>
            </div>
          </Row>
        {del && (
          <Row title="Delete your account" desc="This removes your account and all of its progress, decks and notes for good. It cannot be undone.">
            <form className="voice-pick" onSubmit={removeAccount}>
              <input type={me?.hasPassword === false ? 'email' : 'password'} autoComplete={me?.hasPassword === false ? 'email' : 'current-password'} placeholder={me?.hasPassword === false ? 'Type your account email' : 'Your password'} value={del.pw} onChange={e => setDel({ ...del, pw: e.target.value })} />
              <button className="btn danger small" disabled={!del.pw || del.busy}>{del.busy ? 'Deleting…' : 'Delete for good'}</button>
              <button type="button" className="btn soft small" onClick={() => setDel(null)}>Cancel</button>
              {del.err && <small className="muted">{del.err}</small>}
            </form>
          </Row>
        )}
        </>) : (
          <Row title="Cloud sync" desc={syncKey()
            ? `Syncing with lanternhsk.com. Last synced ${ago(sync.at)}.`
            : 'Local dev: paste the sync key (LANTERN_KEY in .env.local) to sync this copy with the hosted app.'}>
            {syncKey() ? (
              <div className="voice-pick">
                <span className={`pill-status ${sync.status === 'ok' ? 'on' : ''}`}>{SYNC_LABEL[sync.status] ?? sync.status}</span>
                <button className="btn soft small" onClick={onSync}>Sync now</button>
                <button className="btn soft small" onClick={() => { if (window.confirm('Stop syncing this copy? Progress stays here.')) { setSyncKey(null); onSync() } }}>Unlink</button>
              </div>
            ) : (
              <div className="voice-pick">
                <input className="text-in" type="password" placeholder="Sync key" value={keyDraft} onChange={e => setKeyDraft(e.target.value)} />
                <button className="btn primary small" disabled={!keyDraft.trim()} onClick={() => { setSyncKey(keyDraft); setKeyDraft(''); onSync() }}>Link</button>
              </div>
            )}
          </Row>
        )}
        <Row title="Appearance" desc="Follow your system, or force light or dark.">
          <Seg value={s.theme} onChange={v => setS({ theme: v })} options={[['system', 'System'], ['light', 'Light'], ['dark', 'Dark']]} />
        </Row>
        <Row title="Daily goal" desc="XP to earn each day. A lesson is roughly 15–20 XP.">
          <Seg value={state.goal} onChange={v => setState(x => ({ ...x, goal: v }))} options={[[10, 'Casual'], [30, 'Regular'], [50, 'Serious'], [80, 'Intense']]} />
        </Row>
        <Row title="New words per day" desc="How many unseen words the Review page introduces each day. Reviews of words you've already met are never capped.">
          <Seg value={state.settings.newPerDay ?? 15} onChange={v => setState(x => ({ ...x, settings: { ...x.settings, newPerDay: v } }))} options={[[5, '5'], [10, '10'], [15, '15'], [25, '25'], [40, '40']]} />
        </Row>
        <Row title="Audio source" desc={clips ? `Studio neural voices: ${clips} clips installed. Anything without a clip uses the browser voice.` : 'Browser voice only. Generate studio audio with scripts/gen-audio.mjs for natural native voices.'}>
          <span className={`pill-status ${clips ? 'on' : ''}`}>{clips ? 'Studio' : 'Browser'}</span>
        </Row>
        <Row title="Browser voice" desc="Fallback voice for anything without studio audio. Novelty voices are hidden.">
          <div className="voice-pick">
            <select aria-label="Browser voice" value={s.voice || voices[0]?.name || ''} onChange={e => setS({ voice: e.target.value })}>
              {voices.map(v => <option key={v.name} value={v.name}>{v.name}{v.localService ? '' : ' (online)'}</option>)}
            </select>
            <button className="btn soft small" onClick={() => speak('你好，我们开始学习吧。')}>▶ Test</button>
          </div>
        </Row>
        <Row title="Speech speed" desc="How fast the Chinese voice speaks.">
          <Seg value={s.rate} onChange={v => setS({ rate: v })} options={[[0.75, 'Slow'], [1, 'Normal'], [1.2, 'Fast']]} />
        </Row>
        <Row title="Show pinyin" desc="Pinyin above characters in lessons and stories.">
          <Toggle label="Show pinyin" on={state.showPinyin} onChange={v => setState(x => ({ ...x, showPinyin: v }))} />
        </Row>
        <Row title="Auto-play audio" desc="Speak new words, listening prompts and story lines automatically.">
          <Toggle label="Auto-play audio" on={s.autoplay} onChange={v => setS({ autoplay: v })} />
        </Row>
        <Row title="Sound effects" desc="Chimes for right and wrong answers.">
          <Toggle label="Sound effects" on={s.sound} onChange={v => setS({ sound: v })} />
        </Row>
      </section>
      <section className="panel settings-list danger">
        <Row title="Reset progress" desc="Clears XP, streak, lessons, stories and word history in this browser. Settings are kept.">
          {confirm
            ? <div className="confirm-row"><button className="btn soft" onClick={() => setConfirm(false)}>Cancel</button><button className="btn danger" onClick={() => { onReset(); setConfirm(false) }}>Yes, reset everything</button></div>
            : <button className="btn soft" onClick={() => setConfirm(true)}>Reset…</button>}
        </Row>
      </section>
      <p className="muted small center">Audio uses your browser's built-in Chinese voice. On a Mac, add the “Tingting” or “Meijia” voice in System Settings › Accessibility › Spoken Content for best quality.</p>
    </div>
  )
}

function Row({ title, desc, children }) {
  return (
    <div className="set-row">
      <div><b>{title}</b><p className="muted small">{desc}</p></div>
      <div>{children}</div>
    </div>
  )
}
function Toggle({ label, on, onChange }) {
  return <button className={`switch ${on ? 'on' : ''}`} onClick={() => onChange(!on)} role="switch" aria-checked={on} aria-label={label}><i /></button>
}
