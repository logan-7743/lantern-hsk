import { useEffect, useMemo, useRef, useState } from 'react'
import MEDIA from '../data/media'
import { WORD_BY_ID } from '../data/index'
import { DUNNO, RIGHT, WRONG, answered, mistakes } from '../lib/answers'
import { buildClips, hanOf, segments } from '../lib/clips'
import { confetti } from '../lib/confetti'
import { useBack } from '../lib/nav'
import { sfx } from '../lib/sfx'
import { courseWords, diffZh, runs, wordsHeard } from '../lib/transcribe'
import { shuffle } from '../lib/util'
import { clipPlayer } from '../lib/youtube'
import { loadSubs } from './SmartSubs'
import './clipquiz.css'

// "What did they say?" A few seconds of a real video play and stop; the learner picks or types the line.
// The lines come from the timed subtitles in public/subs. Many of these videos have Chinese subtitles in the picture
// itself, at any height, so the picture stays covered until the question is answered.

const N = 8, VIDEOS = 4
const CAUGHT = 0.9 // share of the characters that counts as right when typing: the subtitles themselves leave out the odd 就 or 啊
const MODE = 'lantern-clip-mode'
const slowOrder = { slow: 0, natural: 1, fast: 2 }

// Loads a few videos' subtitles and builds a session. null: this copy of the app has no subtitle files.
async function build(state, level) {
  const videos = MEDIA.filter(m => m.youtubeId && m.kind === 'video')
  // Easier videos first for learners below the videos' own level; always some variety.
  const order = shuffle(videos).map(m => [m, Math.random() * 2 + (level && level < m.level ? slowOrder[m.pace] ?? 1 : 0)]).sort((a, b) => a[1] - b[1])
  const pool = []
  let got = 0
  for (const [m] of order) {
    const cues = await loadSubs(m.youtubeId)
    if (!cues) continue
    const segs = segments(m, cues)
    if (segs.length < 4) continue
    pool.push(...segs)
    if (++got === VIDEOS) break
  }
  if (!pool.length) return null
  const heard = new Set((state.answers?.log || []).filter(e => e.s === 'clip').map(e => e.q))
  const missed = new Set(mistakes(state.answers).missed.map(m => m.q))
  return buildClips(pool, { n: N, level: level || 4, missed, heard })
}

export default function ClipQuiz({ state, level, onAnswer, onAward, onClose }) {
  useBack(onClose)
  const [mode, setMode] = useState(() => { try { return localStorage.getItem(MODE) === 'type' ? 'type' : 'pick' } catch { return 'pick' } })
  const [set, setSet] = useState(undefined) // undefined: loading, null: no subtitles, 'offline', or { spare }
  const [list, setList] = useState([])
  const [i, setI] = useState(-1) // -1: not started
  const [clip, setClip] = useState('loading') // the player: loading | playing | ended | blocked | failed
  const [res, setRes] = useState(null) // { ok, dunno, diff, chose }
  const [sel, setSel] = useState(null) // picked option, or typed text
  const [swap, setSwap] = useState(0) // questions replaced because their video wouldn't play
  const [first, setFirst] = useState({}) // key → right on the first try
  const frame = useRef(null), player = useRef(null), root = useRef(null), next = useRef(null)
  const plays = useRef(0), t0 = useRef(0), scored = useRef({ n: 0, of: 0, paid: false })
  const failRef = useRef(), q = list[i], done = i >= 0 && i >= list.length
  const pickMode = m => { setMode(m); setSel(null); try { localStorage.setItem(MODE, m) } catch { /* private mode */ } }

  async function load() {
    setSet(undefined); setList([]); setI(-1); setRes(null); setSel(null); setFirst({}); setSwap(0)
    scored.current = { n: 0, of: 0, paid: false }
    const s = await build(state, level)
    setSet(s || (navigator.onLine ? null : 'offline'))
    if (s) setList(s.questions)
  }
  useEffect(() => { load() }, [])
  useEffect(() => {
    const was = document.body.style.overflow
    document.body.style.overflow = 'hidden'
    return () => { document.body.style.overflow = was === 'hidden' ? '' : was }
  }, [])

  // XP for the first tries, once: at the end, or for what was answered if the learner stops early.
  const pay = useRef(); pay.current = () => {
    const s = scored.current
    if (s.paid || !s.of) return
    s.paid = true
    onAward(2 * s.of + 2 * s.n, { kind: 'clips', label: 'What did they say?', n: s.of, acc: s.n / s.of })
  }
  useEffect(() => () => { player.current?.destroy(); pay.current() }, [])

  failRef.current = why => {
    if (why === 'load') return setClip('failed')
    // This video can't be played here: take its questions out and put spare ones in.
    const bad = q.video.id, spare = set.spare.filter(s => s.video.id !== bad)
    const lost = list.slice(i).filter(x => x.video.id === bad), fresh = spare.slice(0, lost.filter(x => !x.retry).length)
    setSet({ spare: spare.slice(fresh.length) })
    setSwap(n => n + 1)
    const rest = [...list.slice(0, i), ...list.slice(i).filter(x => x.video.id !== bad), ...fresh]
    setList(rest)
    if (rest[i]) show(rest[i])
    else finish()
  }
  function start() {
    // The player must be made inside the tap, so the browser lets it make sound.
    player.current?.destroy()
    player.current = clipPlayer(frame.current, { state: setClip, fail: why => failRef.current(why) })
    setI(0); show(list[0])
  }
  function play(x, rate = 1) { plays.current++; player.current.play(x.video.youtubeId, x.from, x.to, rate) }
  function show(x) { setRes(null); setSel(null); plays.current = 0; t0.current = 0; play(x); root.current?.scrollTo(0, 0) }
  useEffect(() => { if (clip === 'ended' && !t0.current) t0.current = performance.now() }, [clip])
  useEffect(() => { if (!res) return; next.current?.focus({ preventScroll: true }); root.current?.querySelector('.clipq-answer')?.scrollIntoView({ block: 'nearest' }) }, [res])

  function answer(value) { // null: I don't know
    if (res) return
    const typed = mode === 'type', dunno = value == null
    const diff = typed && !dunno ? diffZh(q.zh, value) : null
    const ok = !dunno && (typed ? diff.score >= CAUGHT && diff.extra <= Math.max(1, diff.total * 0.2) : value === q.zh)
    const ms = t0.current ? performance.now() - t0.current : null
    const heard = diff && wordsHeard(diff)
    answered({
      s: 'clip', k: 'listen', v: typed ? 'type' : 'pick', q: q.zh, o: ok ? RIGHT : dunno ? DUNNO : WRONG, c: value, ms, l: q.video.level, n: q.retry,
      w: heard ? heard.map(({ word, ok }) => (ok ? '' : '-') + word.h) : courseWords(q.zh), p: diff && [diff.hit, diff.total],
    })
    if (!q.retry) {
      // Typing shows which words were heard, like dictation. Picking a line doesn't, so it leaves the words alone.
      heard?.forEach(({ word, ok }) => onAnswer(word.h, ok, { ms, skill: 'listen' }))
      scored.current.of++; if (ok) scored.current.n++
      setFirst(f => ({ ...f, [q.key]: ok }))
      if (!ok) setList(l => [...l, { ...q, retry: true, key: q.key + 'r', options: shuffle(q.options) }])
    }
    ok ? sfx.correct() : sfx.wrong()
    setRes({ ok, dunno, diff, chose: value })
  }
  function finish() {
    player.current?.stop()
    pay.current()
    const { n, of } = scored.current
    if (of) { sfx.complete(); if (n >= of * 0.8) confetti() }
  }
  function move() {
    setSwap(0)
    setI(i + 1)
    if (list[i + 1]) show(list[i + 1])
    else finish()
  }
  const say = { loading: 'Loading the clip…', playing: 'Listen…', ended: 'What did they say?' }[clip]
  const ready = clip === 'ended' || plays.current > 1 || t0.current > 0 // heard at least once
  const canPlay = clip === 'ended' || clip === 'playing' || clip === 'loading'

  useEffect(() => {
    const key = e => {
      if (e.target.closest?.('input, textarea') || e.metaKey || e.ctrlKey || e.altKey || !q || res || mode !== 'pick' || !ready) return
      if (q.options[+e.key - 1]) setSel(q.options[+e.key - 1])
      else if (e.key === 'Enter' && sel && e.target.tagName !== 'BUTTON') answer(sel)
    }
    window.addEventListener('keydown', key)
    return () => window.removeEventListener('keydown', key)
  })

  const { n, of } = scored.current
  const missed = done ? list.filter(x => !x.retry && first[x.key] === false) : []
  const playing = i >= 0 && !done && clip !== 'failed'
  return (
    <div className="clipq" ref={root} role="dialog" aria-modal="true" aria-label="What did they say?">
      <div className="lesson">
        <header className="lesson-top">
          <button className="icon-btn" onClick={onClose} aria-label="Close">✕</button>
          <div className="bar"><div style={{ width: `${list.length ? (Math.max(0, i) / list.length) * 100 : 0}%` }} /></div>
        </header>
        <main className="lesson-body">
          {/* One player for the whole session. It stays in place (hidden between screens) so sound stays allowed. */}
          <div className={`clipq-screen ${q?.video.format === 'short' ? 'tall' : ''}`} hidden={!playing}>
            <div className="clipq-frame" ref={frame} />
            {!res && clip !== 'blocked' && (
              <div className="clipq-cover">
                <span className={`clipq-wave ${clip === 'playing' ? 'on' : ''}`} aria-hidden="true"><i /><i /><i /><i /><i /></span>
                <b role="status">{say}</b>
                <small>The picture stays hidden until you answer: it often has the subtitles in it.</small>
              </div>
            )}
          </div>

          {i < 0 && (
            <div className="clipq-intro">
              <h2>What did they say?</h2>
              {set === undefined && <p className="muted">Finding lines for you…</p>}
              {set === 'offline' && <><p>You’re offline. The clips play from YouTube, so this needs a connection.</p><button className="btn primary" onClick={load}>Try again</button></>}
              {set === null && <p>No clips are available in this copy of Lantern: they need the subtitle files, which are not part of the public code.</p>}
              {set?.spare && list.length > 0 && <>
                <p>A few seconds of a real video play, then stop. {list.length} lines, at the speed people really talk. You can replay each one as often as you like.</p>
                <Modes mode={mode} set={pickMode} />
                <p className="muted small">{mode === 'pick' ? 'Pick the line you heard out of four.' : 'Type the line with your Chinese keyboard. Each word you catch or miss counts in your review, like dictation.'}</p>
                <button className="btn primary clipq-go" onClick={start}>▶ Start</button>
              </>}
              {set?.spare && !list.length && <p>No lines could be made this time. <button className="link-btn" onClick={load}>Try again</button></p>}
            </div>
          )}

          {i >= 0 && !done && clip === 'failed' && (
            <div className="clipq-intro" role="alert">
              <h2>{navigator.onLine ? 'YouTube didn’t load' : 'You’re offline'}</h2>
              <p>{navigator.onLine ? 'The clips play from YouTube. It may be blocked on this network or by an extension.' : 'The clips play from YouTube, so this needs a connection.'} Your answers so far are saved.</p>
              <button className="btn primary" onClick={() => play(q)}>Try again</button>
            </div>
          )}

          {playing && q && (
            <div className="clipq-q">
              {clip === 'blocked' && <p className="clipq-note" role="alert">The video hasn’t started. If an ad is showing, let it finish. If not, tap ▶ on the video once: the picture hides again and the line plays. <button className="link-btn" onClick={() => failRef.current('video')}>Skip this video</button></p>}
              {swap > 0 && <p className="clipq-note">A video couldn’t be played here, so its lines were swapped for others.</p>}
              {q.retry && <div className="retry-tag">↺ One more try at this one</div>}
              <div className="clipq-tools">
                <button className="btn soft small" disabled={!canPlay} onClick={() => play(q)}>↻ Replay</button>
                <button className="btn soft small" disabled={!canPlay} onClick={() => play(q, 0.75)}>🐢 Slower</button>
                {!res && <Modes mode={mode} set={pickMode} />}
              </div>

              {mode === 'pick' || res?.chose && !res.diff ? (
                <div className="options" role="group" aria-label="What did they say?">
                  {q.options.map((o, k) => {
                    const right = o === q.zh
                    return (
                      <button key={o} disabled={!!res || !ready} aria-pressed={sel === o}
                        className={`option ${res ? (right ? 'right' : o === res.chose ? 'wrong' : 'dim') : sel === o ? 'selected' : ''}`} onClick={() => setSel(o)}>
                        <span className="num">{k + 1}</span><span className="clipq-zh">{plain(o)}</span>
                      </button>
                    )
                  })}
                </div>
              ) : !res && (
                <textarea className="text-in zh-in tx-in" rows={2} value={sel || ''} onChange={e => setSel(e.target.value)} aria-label="Type what they said"
                  autoCapitalize="off" autoCorrect="off" autoComplete="off" spellCheck={false} enterKeyHint="done" placeholder="Type what you heard…"
                  onKeyDown={e => { if (e.key === 'Enter' && !e.nativeEvent.isComposing) { e.preventDefault(); if (hanOf(sel)) answer(sel) } }} />
              )}
              {!res && <button className="btn soft idk" disabled={!ready} onClick={() => answer(null)}>I don’t know</button>}
              {res && <Answer q={q} res={res} />}
            </div>
          )}

          {done && (
            <div className="wm-result clipq-end">
              {of > 0 ? <>
                <b>{n} of {of}</b>
                <span className="muted">{n === of ? 'You caught every line. 太棒了!' : 'on the first try. The lines you missed:'}</span>
              </> : <span>None of these videos could be played here. Try again later, or on another network.</span>}
              {missed.length > 0 && <ul>{missed.map(x => <li key={x.key}><Zh q={x} /><small className="muted">{x.en}</small></li>)}</ul>}
              <div><button className="btn primary" onClick={load}>{of ? 'Another set' : 'Try again'}</button><button className="btn soft" onClick={onClose}>Back to Watch</button></div>
            </div>
          )}
        </main>
        {playing && q && (
          <footer className={`lesson-foot ${res ? (res.ok ? 'ok' : 'bad') : ''}`}>
            <div className="foot-inner">
              <div className="feedback" role="status">{res && <b className="fb-title"><span className="fb-icon">{res.ok ? '✓' : '✕'}</span>{verdict(res)}</b>}</div>
              {res ? <button ref={next} className="btn primary" onClick={move}>Continue</button>
                : <button className="btn primary" disabled={!ready || (mode === 'pick' ? !sel : !hanOf(sel))} onClick={() => answer(sel)}>Check</button>}
            </div>
          </footer>
        )}
      </div>
    </div>
  )
}

// Only some videos have punctuation in their subtitles, which would hint at which options belong together.
const plain = s => s.replace(/[\p{P}\s]+/gu, ' ').trim()
const verdict = ({ ok, dunno, diff }) => (dunno ? 'Here it is' : !diff ? (ok ? 'That’s it' : 'Not that one') : diff.exact ? 'Every word!' : `${Math.round(diff.score * 100)}% caught`)

const Modes = ({ mode, set }) => (
  <div className="seg" role="group" aria-label="How to answer">
    {[['pick', 'Pick'], ['type', 'Type']].map(([m, name]) => <button key={m} className={mode === m ? 'active' : ''} aria-pressed={mode === m} onClick={() => set(m)}>{name}</button>)}
  </div>
)

// The line word by word (tap one to look it up), with the characters that weren't caught in red.
function Zh({ q, diff }) {
  let at = 0
  return (
    <div className="line-zh clipq-line">
      {q.tokens.map((t, k) => {
        if (!t.p) return <span key={k}>{t.t}</span>
        const marks = [...t.t].map(c => ({ c, ok: !diff || !/[\p{Script=Han}0-9a-zA-Z]/u.test(c) || (diff.target[at++]?.ok ?? true) }))
        return <span key={k} className={`zw ${WORD_BY_ID[t.t] ? 'course' : ''}`}>{runs(marks).map((r, j) => (r.ok ? r.t : <span key={j} className="tx-miss">{r.t}</span>))}</span>
      })}
    </div>
  )
}

function Answer({ q, res }) {
  const py = useMemo(() => q.tokens.map(t => t.p || '').join(' ').replace(/\s+/g, ' ').trim(), [q])
  const v = q.video
  return (
    <div className="clipq-answer">
      <Zh q={q} diff={res.diff} />
      <div className="line-py">{py}</div>
      <div className="line-en">{q.en}</div>
      {res.diff && !res.diff.exact && (
        <div className="tx-yours"><small>You wrote </small>{runs(res.diff.input).map((r, k) => <span key={k} className={r.ok ? '' : 'tx-wrong'}>{r.t}</span>)}</div>
      )}
      <p className="muted small">Tap a word for its meaning. From <a href={`https://www.youtube.com/watch?v=${v.youtubeId}&t=${Math.floor(q.start)}s`} target="_blank" rel="noopener noreferrer">{v.topic} · {v.creator} ↗</a></p>
    </div>
  )
}
