import { useEffect, useLayoutEffect, useRef, useState } from 'react'
import { speak } from '../lib/speech'
import { stripTones } from '../lib/pinyin'
import { shuffle } from '../lib/util'
import { canRecognize, recognize, similarity, normalizeZh } from '../lib/listen'
import { sfx } from '../lib/sfx'
import { confetti } from '../lib/confetti'
import { skillOf } from '../lib/analytics'
import { courseWords, diffZh, runs, wordsHeard } from '../lib/transcribe'
import { accuracyOf, better, dictated, missedIn, percent } from '../lib/score'
import { dictLoaded, loadDict } from '../lib/dict'
import { storyVoiceRoles } from '../lib/voices'
import StoryLine, { sideOf } from './StoryLine'
import { DUNNO, RIGHT, WRONG, answered } from '../lib/answers'

// Returns { correct, answer } for exercises that use the Check button.
function grade(ex, sel, accepted = {}) {
  if (ex.type === 'choice') return { correct: sel === ex.answer, answer: ex.options[ex.answer].label }
  if (ex.type === 'type') return { correct: stripTones(sel) === stripTones(ex.word.p), answer: ex.word.p }
  if (ex.type === 'write') {
    const mine = normalizeZh(sel)
    const ok = mine === normalizeZh(ex.target) || (accepted[ex.target] || []).some(a => normalizeZh(a) === mine)
    return { correct: ok, answer: ex.target }
  }
  if (ex.type === 'transcribe') { const d = diffZh(ex.text, sel); return { correct: d.exact, answer: ex.text, diff: d } }
  if (ex.type === 'sentence') return { correct: sel.map(i => ex.bank[i]).join('') === ex.zh.join(''), answer: ex.zh.join('') }
}

// Selection is validated by type, so a stale value from the previous exercise can never crash a render.
const canCheck = (ex, sel) =>
  ex.type === 'choice' ? typeof sel === 'number'
    : ex.type === 'type' || ex.type === 'write' || ex.type === 'transcribe' ? typeof sel === 'string' && !!sel.trim()
      : ex.type === 'sentence' ? Array.isArray(sel) && sel.length > 0 : false

const UNGRADED = new Set(['teach', 'tip'])

// What an exercise plays aloud as its question (null when the question is read, not heard).
// The footer keeps a replay button for these, so the audio stays in reach when the phone keyboard covers the big one.
function audioOf(ex) {
  if (ex.type === 'transcribe') return { text: ex.text, voice: ex.voice, rate: 0.9 }
  if (ex.type === 'sentence') return ex.audio ? { text: ex.zh.join('') } : null
  if (ex.type === 'choice') return ex.mode === 'listen' ? { text: ex.word.h } : null
  if (ex.type === 'write' || ex.type === 'type') return ex.audio ? { text: ex.word.h } : null
  return null
}
// Once answered, everything with Chinese in it can be heard again, whether or not it was a listening question.
const answerAudio = ex => {
  const text = ex.type === 'sentence' ? ex.zh.join('') : ex.target || ex.text || ex.word?.h
  return text ? { text, voice: ex.voice, rate: 0.9 } : null
}
const GIVE_UP = new Set(['choice', 'type', 'write', 'transcribe', 'sentence'])
// What the learner put, as text.
const given = (ex, sel, heard) => (ex.type === 'speak' ? heard : ex.type === 'choice' ? ex.options[sel]?.label : ex.type === 'sentence' ? sel.map(i => ex.bank[i]).join('') : sel)
// What a "too easy / too hard" rating is attached to: the word, or the sentence.
export const itemOf = ex => ex.word?.h || ex.text || ex.target || ex.zh?.join('') || null
const RATES = [['easy', 'Too easy', 'Show me less of this'], ['ok', 'Just right', 'Keep it at this level'], ['hard', 'Too hard', 'Give me more practice on this']]
// Keeps the keyboard up (and the text field focused) when a footer button is tapped on a phone.
const keepFocus = e => e.preventDefault()

export default function Lesson({ from = 'lesson', level, title, exercises, story, showPinyin, accent, passMark, autoplay = true, accepted, onAccept, onAnswer, onFinish, onQuit, onCost, ratings = {}, onRate }) {
  const [judging, setJudging] = useState(false)
  const [queue, setQueue] = useState(exercises)
  const [i, setI] = useState(0)
  const [sel, setSel] = useState(null)
  const [result, setResult] = useState(null)
  const [graded, setGraded] = useState(0)
  const [scores, setScores] = useState({}) // item key -> { got, of } (see lib/score.js)
  const [before, setBefore] = useState(null) // the score before going over the missed lines, once the learner chose to
  // Only dictation: missed lines wait for the learner to ask for them at the end, instead of coming back by themselves.
  const askFirst = !passMark && exercises.every(e => UNGRADED.has(e.type) || e.type === 'transcribe')
  const [combo, setCombo] = useState(0)
  const [bestCombo, setBestCombo] = useState(0)
  const [comboFlash, setComboFlash] = useState(null)
  const [done, setDone] = useState(false)
  const ex = queue[i]
  // Response timing: from when the exercise appears to the first pick (choices) or to Check (typed answers).
  const timing = useRef({ start: 0, pick: null })
  const startedAt = useRef(Date.now())
  const pick = v => { if (timing.current.pick == null) timing.current.pick = performance.now(); setSel(v) }

  useEffect(() => {
    setSel(ex?.type === 'sentence' ? [] : null)
    timing.current = { start: performance.now(), pick: null }
    if (!autoplay || !ex) return
    if (ex.type === 'teach') speak(ex.word.h)
    if (ex.type === 'choice' && ex.mode === 'listen') speak(ex.word.h)
    if (ex.audio) speak(ex.type === 'sentence' ? ex.zh.join('') : ex.word.h)
    if (ex.type === 'transcribe') speak(ex.text, 0.9, ex.voice)
  }, [ex?.key])

  function bumpCombo(correct) {
    if (!correct) { setCombo(0); return }
    const c = combo + 1
    setCombo(c)
    setBestCombo(b => Math.max(b, c))
    if (c >= 3 && c % 3 === 0) { setComboFlash(c); sfx.combo(); setTimeout(() => setComboFlash(null), 1400) }
    else sfx.correct()
  }

  function score(points) {
    setGraded(n => n + 1)
    setScores(s => ({ ...s, [ex.again || ex.key]: ex.again ? better(s[ex.again], points) : points }))
  }

  // points: part marks for a dictated line; everything else is right or wrong.
  function record(correct, answer, extra = {}, points = null) {
    const ms = ex.type === 'speak' ? null : (timing.current.pick ?? performance.now()) - timing.current.start
    if (ex.word) onAnswer(ex.word.h, correct, { ms, skill: skillOf(ex) })
    const heard = extra.diff && !extra.gaveUp ? wordsHeard(extra.diff).map(({ word, ok }) => (ok ? '' : '-') + word.h) : null
    answered({
      s: from, k: ex.type === 'transcribe' || (ex.type === 'sentence' && ex.audio) ? 'listen' : ex.type === 'sentence' ? 'produce' : skillOf(ex), v: ex.mode || ex.type,
      q: ex.word?.h || itemOf(ex), o: correct ? RIGHT : extra.gaveUp ? DUNNO : WRONG, c: extra.gaveUp ? null : given(ex, sel, answer),
      ms, l: ex.word?.level || level, w: ex.word ? null : heard || courseWords(itemOf(ex)), n: ex.retry, u: extra.unchecked, p: heard && [extra.diff.hit, extra.diff.total],
    })
    score(points || { got: correct ? 1 : 0, of: 1 })
    bumpCombo(correct)
    if (!correct) {
      sfx.wrong()
      // Missed items come back at the end of the lesson instead of costing "lives".
      if (!passMark && !ex.retry && !askFirst) setQueue(q => [...q, { ...ex, key: ex.key + 'r', retry: true }])
    }
    setResult({ correct, answer, ...extra })
    const said = ex.type === 'sentence' ? ex.zh.join('') : ex.target || ex.text || ex.word?.h
    if (ex.type === 'transcribe') speak(ex.text, 0.9, ex.voice)
    else if (said && ex.type !== 'speak') speak(said)
  }

  // Free-form answers that don't match: ask the AI judge (a correct alternative joins the answer bank for next time).
  async function judge(r) {
    setJudging(true)
    try {
      const res = await fetch('/api/judge', { method: 'POST', headers: { 'content-type': 'application/json' },
        body: JSON.stringify({ en: ex.en, target: ex.target, answer: sel }) })
      if (!res.ok) throw new Error(res.status)
      const v = await res.json()
      if (v.verdict === 'correct') onAccept?.(ex.target, sel.trim())
      record(v.verdict === 'correct', r.answer, { ai: v, yours: sel.trim() })
    } catch {
      record(false, r.answer, { aiDown: true, unchecked: true })
    } finally { setJudging(false) }
  }

  function check() {
    if (!canCheck(ex, sel) || judging) return
    const r = grade(ex, sel, accepted)
    if (ex.type === 'write' && !r.correct && navigator.onLine) return judge(r)
    if (r.diff) {
      // Every course word in the sentence counts as a listening attempt: heard in full, or missed.
      const ms = performance.now() - timing.current.start
      wordsHeard(r.diff).forEach(({ word, ok }) => onAnswer(word.h, ok, { ms, skill: 'listen' }))
    }
    record(r.correct, r.answer, r.diff ? { diff: r.diff } : ex.type === 'write' && !r.correct ? { unchecked: true } : {}, r.diff && dictated(r.diff)) // offline, another right answer can’t be recognised
  }

  // "I don't know": counts as a miss and shows the answer, like any other miss.
  function giveUp() {
    if (result || judging || !GIVE_UP.has(ex.type)) return
    const r = grade(ex, ex.type === 'sentence' ? [] : ex.type === 'choice' ? -1 : '', accepted)
    record(false, r.answer, { gaveUp: true }, r.diff && dictated(r.diff))
  }
  const audio = ex && (result ? answerAudio(ex) : audioOf(ex))
  const replay = slow => audio && speak(audio.text, slow ? 0.6 : audio.rate, audio.voice)
  const item = ex ? itemOf(ex) : null

  const accuracy = accuracyOf(scores)
  const missed = askFirst ? missedIn(scores) : []
  const passed = passMark ? accuracy >= passMark : true
  const xp = passed ? 10 + Math.round(10 * accuracy) : 5
  const finish = () => onFinish(xp, accuracy, passed, { n: graded, dur: Date.now() - startedAt.current })

  // Once the lesson has been finished, leaving keeps its score, also halfway through going over the missed lines.
  useEffect(() => { onCost?.(done || before != null ? { finish } : graded ? { ask: true } : null) }, [done, graded, before])

  function next() {
    setResult(null)
    setSel(null) // with the question it belonged to, so the next text box never opens with the last answer in it
    if (i + 1 >= queue.length) {
      setDone(true)
      if (passed) { sfx.complete(); confetti(accent ? [accent, '#f5c542', '#16a085', '#ffffff'] : undefined) }
    } else setI(i + 1)
  }

  function reviewMissed() {
    setBefore(b => b ?? accuracy)
    setQueue(exercises.filter(e => missed.includes(e.key)).map(e => ({ ...e, key: `${e.key}r${graded}`, again: e.key, retry: true })))
    setI(0); setSel(null); setDone(false)
  }

  // Keyboard: Enter = check/continue, 1-4 = choose option, Esc = quit.
  const keyRef = useRef()
  keyRef.current = e => {
    if (e.isComposing || e.keyCode === 229) return // Enter that confirms a Chinese IME candidate
    if (e.key === 'Escape') return onQuit()
    if (done) { if (e.key === 'Enter' && !/^(BUTTON|SUMMARY)$/.test(document.activeElement?.tagName)) finish(); return }
    if (e.key === 'Enter') {
      // Otherwise the same key press goes on to type a line break into the next question's text box, or to press a focused button.
      e.preventDefault()
      if (result || UNGRADED.has(ex.type)) next()
      else if (ex.type !== 'speak') check()
    } else if (!result && ex.type === 'choice' && /^[1-4]$/.test(e.key) && document.activeElement?.tagName !== 'INPUT') {
      pick(+e.key - 1); sfx.tap()
    }
  }
  useEffect(() => {
    const h = e => keyRef.current(e)
    window.addEventListener('keydown', h)
    return () => window.removeEventListener('keydown', h)
  }, [])

  // iOS: the on-screen keyboard covers position:fixed footers. Track its height so the Check bar rides above it.
  useEffect(() => {
    const vv = window.visualViewport
    if (!vv) return
    const root = document.documentElement
    const upd = () => {
      const kb = window.innerHeight - vv.height - vv.offsetTop
      root.style.setProperty('--kb', kb > 60 ? `${Math.round(kb)}px` : '0px')
    }
    vv.addEventListener('resize', upd); vv.addEventListener('scroll', upd); upd()
    return () => { vv.removeEventListener('resize', upd); vv.removeEventListener('scroll', upd); root.style.removeProperty('--kb') }
  }, [])

  const style = { '--accent': accent }

  if (done) {
    return (
      <div className="lesson done" style={style}>
        <div className="done-card">
          <div className={`done-badge ${passed ? '' : 'fail'}`}>{passed ? '成' : '再'}</div>
          <h2>{passMark ? (passed ? 'Test passed!' : 'Not quite yet') : 'Lesson complete'}</h2>
          <p className="muted">
            {passMark
              ? passed ? 'Those lessons are now unlocked. 加油!' : `You need ${Math.round(passMark * 100)}% to test out. Work through the lessons and try again later.`
              : before != null && accuracy > before ? `Up from ${percent(before)}%. 进步了!` : accuracy === 1 ? 'Flawless. 太棒了!' : accuracy > 0.8 ? 'Great work. 很好!' : 'Every mistake is a word you just learned. 加油!'}
          </p>
          <div className="done-stats">
            <Stat label="XP earned" value={xp} prefix="+" tone="gold" />
            <Stat label="Accuracy" value={percent(accuracy)} suffix="%" tone="jade" />
            <Stat label="Best combo" value={bestCombo} tone="accent" />
          </div>
          {askFirst && <p className="muted small">Accuracy is the share of characters you caught.</p>}
          <button className="btn primary wide" onClick={finish}>{missed.length ? 'Finish' : 'Continue'}</button>
          {missed.length > 0 && <button className="btn soft wide" onClick={reviewMissed}>↺ Go over the {missed.length === 1 ? 'line' : `${missed.length} lines`} you missed and raise your score</button>}
          {story && <details className="done-story"><summary>Read the whole story</summary><StorySoFar story={story} upTo={story.items.length} py={showPinyin} /></details>}
        </div>
      </div>
    )
  }

  const progress = (i + (result ? 1 : 0)) / queue.length
  const replays = <>
    <button className="foot-tool" onMouseDown={keepFocus} onClick={() => replay(false)} title="Play it again" aria-label="Play again">🔊</button>
    <button className="foot-tool" onMouseDown={keepFocus} onClick={() => replay(true)} title="Play it slowly" aria-label="Play slowly">🐢</button>
  </>
  return (
    <div className="lesson" style={style}>
      <header className="lesson-top">
        <button className="icon-btn" onClick={onQuit} title="Quit (Esc)" aria-label="Quit">✕</button>
        <div className="bar"><div style={{ width: `${progress * 100}%` }}><span className="bar-shine" /></div></div>
        <div className={`combo ${combo >= 2 ? 'on' : ''}`} title="Answers in a row">🔥 {combo}</div>
      </header>
      <div className="lesson-title">
        <span>{title}</span>
        {item && onRate && result && (
          <span className="rate" role="group" aria-label="How hard is this one for you?">
            {RATES.map(([id, label, tip]) => (
              <button key={id} className={ratings[item]?.r === id ? `on ${id}` : ''} title={tip} aria-pressed={ratings[item]?.r === id}
                onMouseDown={keepFocus} onClick={() => { onRate(item, ratings[item]?.r === id ? null : id, ex); sfx.tap() }}>{label}</button>
            ))}
          </span>
        )}
      </div>
      {comboFlash && <div className="combo-flash" key={comboFlash}>{comboFlash} in a row!</div>}

      <main className={`lesson-body ${story ? 'dict-story' : ''}`} key={story ? 'story' : ex.key}>
        {story && <StorySoFar story={story} upTo={ex.at + (result ? 1 : 0)} py={showPinyin} follow />}
        <div className="dict-now" key={ex.key}>
        {ex.retry && <div className="retry-tag">↺ One more try at this one</div>}
        {ex.why && !ex.retry && <div className="why-tag">{ex.why}</div>}
        {ex.type === 'tip' && <Tip ex={ex} />}
        {ex.type === 'teach' && <Teach ex={ex} />}
        {ex.type === 'choice' && <Choice ex={ex} sel={sel} setSel={pick} locked={!!result} showPinyin={showPinyin} />}
        {ex.type === 'type' && <TypePinyin ex={ex} sel={sel} setSel={setSel} locked={!!result} />}
        {ex.type === 'write' && <Write ex={ex} sel={sel} setSel={setSel} locked={!!result} showPinyin={showPinyin} />}
        {ex.type === 'speak' && <Speak ex={ex} showPinyin={showPinyin} locked={!!result} onGrade={(ok, heard) => record(ok, heard)} onSkip={next} />}
        {ex.type === 'transcribe' && <Transcribe ex={ex} sel={sel} setSel={setSel} locked={!!result} />}
        {ex.type === 'sentence' && <Sentence ex={ex} sel={Array.isArray(sel) ? sel : []} setSel={setSel} locked={!!result} />}
        {ex.type === 'match' && <Match ex={ex} showPinyin={showPinyin}
          onDone={mistakes => {
            score({ got: mistakes ? 0 : 1, of: 1 })
            bumpCombo(!mistakes)
            if (mistakes) sfx.correct()
            setResult({ correct: !mistakes, answer: null, match: true })
          }}
          onPair={(h, ok, instead, again) => { onAnswer(h, ok, { skill: 'recog' }); answered({ s: from, k: 'recog', v: 'match', q: h, o: ok ? RIGHT : WRONG, c: instead, n: again || ex.retry }); ok ? sfx.tap() : sfx.wrong() }} />}
        </div>
      </main>

      <footer className={`lesson-foot ${result ? (result.correct ? 'ok' : 'bad') : ''}`}>
        <div className="foot-inner">
          <div className="feedback">{result && <Feedback ex={ex} result={result} />}</div>
          {UNGRADED.has(ex.type) || result
            ? <>
              {result && audio && <div className="foot-tools">{replays}</div>}
              <button className="btn primary" onClick={next}>Continue</button>
            </>
            : ex.type !== 'match' && ex.type !== 'speak' && <>
              <div className="foot-tools">
                {audio && replays}
                <button className="foot-tool text" disabled={judging} onMouseDown={keepFocus} onClick={giveUp} title={askFirst ? 'Show the answer' : 'Show the answer; it comes back later'}>I don’t know</button>
              </div>
              <button className="btn primary" disabled={!canCheck(ex, sel) || judging} onClick={check}>{judging ? 'Checking with AI…' : 'Check'}</button>
            </>}
        </div>
      </footer>
    </div>
  )
}

function Stat({ label, value, prefix = '', suffix = '', tone }) {
  const [n, setN] = useState(0)
  useEffect(() => {
    let raf, start
    const step = t => {
      start ??= t
      const p = Math.min(1, (t - start) / 900)
      setN(Math.round(value * (1 - Math.pow(1 - p, 3))))
      if (p < 1) raf = requestAnimationFrame(step)
    }
    raf = requestAnimationFrame(step)
    return () => cancelAnimationFrame(raf)
  }, [value])
  return <div className={`stat-tile ${tone}`}><span>{label}</span><b>{prefix}{n}{suffix}</b></div>
}

const PRAISE = ['Nice!', 'Correct!', 'Great!', '对了!', 'Excellent!', '很好!']
function Feedback({ ex, result }) {
  const [praise] = useState(() => PRAISE[Math.floor(Math.random() * PRAISE.length)])
  const w = ex.word
  const detail = w ? `${w.h} · ${w.p} · ${w.e}` : [ex.text || ex.target || ex.zh?.join(''), ex.en].filter(Boolean).join(' · ')
  if (result.ai) {
    const ok = result.correct
    return <>
      <b className="fb-title"><span className="fb-icon">{ok ? '✓' : '✕'}</span>{ok ? 'Also correct!' : 'Not quite'}</b>
      <span className="fb-detail fb-ai">{result.ai.explanation}</span>
      {result.ai.natural && normalizeZh(result.ai.natural) !== normalizeZh(result.yours) && <span className="fb-detail">Most natural: <b className="zh-inline">{result.ai.natural}</b></span>}
      <span className="fb-detail">{ok ? 'Reference' : 'Answer'}: <b className="zh-inline">{result.answer}</b>{ex.en ? ` · ${ex.en}` : ''}</span>
    </>
  }
  if (result.correct) {
    return <><b className="fb-title"><span className="fb-icon">✓</span>{result.match ? 'All matched!' : praise}</b>{!result.match && <span className="fb-detail">{detail}</span>}</>
  }
  if (result.match) return <><b className="fb-title"><span className="fb-icon">!</span>Matched, with a slip</b><span className="fb-detail">Those words will come back in review.</span></>
  if (result.diff) return <TranscribeFeedback ex={ex} d={result.diff} />
  if (ex.type === 'speak') return <><b className="fb-title"><span className="fb-icon">✕</span>Keep practising</b><span className="fb-detail">{result.answer ? `Heard “${result.answer}” · ` : ''}Target: {ex.text}</span></>
  return <><b className="fb-title"><span className="fb-icon">✕</span>{result.gaveUp ? 'Here it is:' : 'Correct answer:'}</b>{result.aiDown && <span className="fb-detail">Couldn’t reach the AI checker, so only the stored answer counts this time.</span>}<span className="fb-answer">{result.answer}</span>{(w || ex.en) && <span className="fb-detail">{w ? `${w.p} · ${w.e}` : ex.en}</span>}</>
}

function Hanzi({ word, showPinyin, size = 'xl' }) {
  return (
    <button className={`hanzi ${size}`} onClick={() => speak(word.h)} title="Play audio">
      {showPinyin && <span className="py">{word.p}</span>}
      <span className="zh">{word.h}</span>
    </button>
  )
}

export function TipBody({ tip }) {
  return (
    <>
      <h2>{tip.title}</h2>
      <p>{tip.body}</p>
      <div className="tip-examples">
        {tip.examples.map(([zh, py, en], k) => (
          <button key={k} className="tip-ex" onClick={() => speak(zh)} style={{ animationDelay: `${120 + k * 80}ms` }}>
            <span className="zh">{zh}</span><span className="py">{py}</span><span className="en">{en}</span>
          </button>
        ))}
      </div>
    </>
  )
}

function Tip({ ex }) {
  return (
    <div className="tip-card">
      <div className="eyebrow">Guide · {ex.unitTitle}</div>
      <TipBody tip={ex.tip} />
    </div>
  )
}

function Teach({ ex }) {
  const w = ex.word
  return (
    <div className="teach">
      <div className="eyebrow">New word · HSK {w.level}</div>
      <div className="teach-card">
        <Hanzi word={w} showPinyin size="xxl" />
        <div className="meaning">{w.e}</div>
      </div>
      <div className="teach-actions">
        <button className="btn soft" onClick={() => speak(w.h)}>🔊 Play</button>
        <button className="btn soft" onClick={() => speak(w.h, 0.6)}>🐢 Slowly</button>
      </div>
    </div>
  )
}

const PROMPTS = {
  meaning: 'What does this mean?',
  reverse: 'Pick the Chinese for',
  listen: 'What did you hear?',
  tones: 'Which pinyin is correct?',
}

function Choice({ ex, sel, setSel, locked, showPinyin }) {
  const w = ex.word
  return (
    <div className="exercise">
      <h3>{PROMPTS[ex.mode]}</h3>
      {ex.mode === 'meaning' && <Hanzi word={w} showPinyin={showPinyin} />}
      {ex.mode === 'tones' && <Hanzi word={w} showPinyin={false} />}
      {ex.mode === 'reverse' && <div className="prompt-en">“{w.e}”</div>}
      {ex.mode === 'listen' && <SpeakerButtons text={w.h} />}
      <div className={`options ${ex.mode === 'meaning' || ex.mode === 'tones' ? 'list' : 'grid'}`}>
        {ex.options.map((o, idx) => {
          const state = locked ? (idx === ex.answer ? 'right' : idx === sel ? 'wrong' : 'dim') : idx === sel ? 'selected' : ''
          return (
            <button key={idx} className={`option ${state}`} disabled={locked} style={{ animationDelay: `${idx * 45}ms` }}
              onClick={() => { setSel(idx); sfx.tap() }}>
              <span className="num">{idx + 1}</span>
              {ex.mode === 'reverse' || ex.mode === 'listen'
                ? <span className="opt-zh">{o.label}{showPinyin && ex.mode === 'reverse' && <small>{o.sub}</small>}</span>
                : <span>{o.label}</span>}
            </button>
          )
        })}
      </div>
    </div>
  )
}

function TypePinyin({ ex, sel, setSel, locked }) {
  return (
    <div className="exercise">
      <h3>{ex.audio ? 'Type what you hear (pinyin)' : 'Type the pinyin'}</h3>
      {ex.audio ? <SpeakerButtons text={ex.word.h} /> : <Hanzi word={ex.word} showPinyin={false} />}
      <input className="text-in" autoFocus disabled={locked} value={typeof sel === 'string' ? sel : ''}
        autoCapitalize="off" autoCorrect="off" autoComplete="off" spellCheck={false} enterKeyHint="go"
        placeholder="e.g. xiexie (tones optional, v = ü)" onChange={e => setSel(e.target.value)} />
    </div>
  )
}

function Write({ ex, sel, setSel, locked, showPinyin }) {
  // No pinyin up front: recalling the word is the point. Several words can share an English gloss, so a hint is a tap away.
  const [hint, setHint] = useState(false)
  return (
    <div className="exercise">
      <h3>{ex.audio ? 'Type what you hear' : ex.word ? 'Write the characters' : 'Write this sentence in Chinese'}</h3>
      {ex.audio
        ? <SpeakerButtons text={ex.word.h} />
        : <div className="prompt-en">“{ex.en}”{ex.word && (hint
            ? <div className="hint">{ex.word.p}</div>
            : !locked && <button className="link-btn hint-btn" onClick={() => setHint(true)}>Need a hint? Show pinyin</button>)}</div>}
      <input className="text-in zh-in" autoFocus disabled={locked} value={typeof sel === 'string' ? sel : ''}
        autoCapitalize="off" autoCorrect="off" autoComplete="off" spellCheck={false} enterKeyHint="go"
        placeholder="Use your Chinese (pinyin) keyboard…" onChange={e => setSel(e.target.value)} />
    </div>
  )
}

function TranscribeFeedback({ ex, d }) {
  const pct = Math.round(d.score * 100)
  return (
    <div className="tx-fb">
      <b className="fb-title"><span className="fb-icon">{d.exact ? '✓' : pct >= 80 ? '!' : '✕'}</span>
        {d.exact ? 'Every word!' : pct >= 80 ? `So close: ${pct}% caught` : `${pct}% caught`}</b>
      <div className="tx-line" title="What was said: red = missed">
        {runs(d.target).map((r, k) => <span key={k} className={r.ok ? 'tx-ok' : 'tx-miss'}>{r.t}</span>)}
      </div>
      {!d.exact && d.extra > 0 && (
        <div className="tx-yours"><small>You wrote </small>
          {runs(d.input).map((r, k) => <span key={k} className={r.ok ? '' : 'tx-wrong'}>{r.t}</span>)}
        </div>
      )}
      {ex.py && <span className="fb-detail">{ex.py}</span>}
      <span className="fb-detail">{ex.en}</span>
    </div>
  )
}

// Story dictation: the lines already done, as the story shows them. The line being asked stays out until it is answered.
function StorySoFar({ story, upTo, py, follow }) {
  const [dict, setDict] = useState(dictLoaded())
  const [roles] = useState(() => storyVoiceRoles(story))
  const end = useRef()
  useEffect(() => { loadDict().then(setDict) }, [])
  useEffect(() => { if (follow && upTo) end.current?.scrollIntoView({ behavior: 'smooth', block: 'start' }) }, [upTo])
  const lines = story.items.map((it, at) => [it, at]).filter(([it, at]) => it.zh && at < upTo)
  return (
    <div className="story-so-far" aria-label="The story so far">
      {lines.map(([it, at], k) => (
        <div key={at} ref={k === lines.length - 1 ? end : null}><StoryLine it={it} side={sideOf(story, it.s)} voice={roles[it.s]} py={py} dict={dict} /></div>
      ))}
    </div>
  )
}

function Transcribe({ ex, sel, setSel, locked }) {
  const [plays, setPlays] = useState(1)
  const [hint, setHint] = useState(false)
  const play = rate => { speak(ex.text, rate, ex.voice); setPlays(p => p + 1) }
  return (
    <div className="exercise">
      <h3>Type exactly what you hear</h3>
      <div className="listen">
        <button className="speaker" onClick={() => play(0.9)} title="Play"><span>🔊</span></button>
        <button className="speaker small" onClick={() => play(0.6)} title="Play slowly">🐢</button>
      </div>
      <div className="tx-meta muted small">
        {ex.speaker ? `${ex.speaker} · ` : ''}played {plays}× · every character counts, punctuation doesn’t
        {' · '}<button className="link-btn" onClick={() => setHint(h => !h)}>{hint ? ex.en : 'show English'}</button>
      </div>
      <textarea className="text-in zh-in tx-in" autoFocus rows={2} disabled={locked} value={typeof sel === 'string' ? sel : ''}
        autoCapitalize="off" autoCorrect="off" autoComplete="off" spellCheck={false} enterKeyHint="go"
        placeholder="Use your Chinese (pinyin) keyboard…" onChange={e => setSel(e.target.value)}
        onKeyDown={e => { if (e.key === 'Enter') e.preventDefault() }} />
    </div>
  )
}

function SpeakerButtons({ text }) {
  return (
    <div className="listen">
      <button className="speaker" onClick={() => speak(text)} title="Play"><span>🔊</span></button>
      <button className="speaker small" onClick={() => speak(text, 0.55)} title="Play slowly">🐢</button>
    </div>
  )
}

function Speak({ ex, showPinyin, locked, onGrade, onSkip }) {
  const [status, setStatus] = useState('idle') // idle | listening | heard | error
  const [tries, setTries] = useState(0)
  const [heard, setHeard] = useState('')
  const [score, setScore] = useState(null)
  const rec = useRef(null)
  useEffect(() => () => rec.current?.abort?.(), [])

  function start() {
    setStatus('listening'); setHeard('')
    rec.current = recognize({
      onResult: alts => {
        const best = alts.map(a => [a, similarity(a, ex.text)]).sort((a, b) => b[1] - a[1])[0]
        setHeard(best[0]); setScore(best[1]); setStatus('heard'); setTries(t => t + 1)
        if (best[1] >= 0.7) onGrade(true, best[0])
        else if (tries + 1 >= 3) onGrade(false, best[0]) // three misses: show the answer and bring it back later
      },
      onError: err => setStatus(err === 'no-speech' ? 'idle' : 'error'),
      onEnd: () => setStatus(s => (s === 'listening' ? 'idle' : s)),
    })
  }

  return (
    <div className="exercise speak-ex">
      <h3>Say this out loud</h3>
      <div className="speak-target">
        {ex.word ? <Hanzi word={ex.word} showPinyin={showPinyin} />
          : <button className="hanzi xl sentence" onClick={() => speak(ex.text)}><span className="zh">{ex.text}</span></button>}
        <div className="muted">{ex.en}</div>
      </div>
      <SpeakerButtons text={ex.text} />
      {!locked && (
        <div className="speak-controls">
          {canRecognize && status !== 'error' ? (
            <>
              <button className={`mic ${status === 'listening' ? 'live' : ''}`} onClick={start} disabled={status === 'listening'}>
                <span className="mic-dot" />{status === 'listening' ? 'Listening…' : status === 'heard' ? 'Try again' : 'Tap and speak'}
              </button>
              {status === 'heard' && (
                <div className="heard">
                  <div className="score-bar"><i style={{ width: `${Math.round(score * 100)}%` }} /></div>
                  Heard <b>{heard || '…'}</b> · {Math.round(score * 100)}% match · try {tries} of 3
                </div>
              )}
              {status === 'idle' && !tries && <p className="muted small">Listen first if you like, then tap and say it. It's scored automatically.</p>}
            </>
          ) : (
            <p className="muted">{status === 'error'
              ? 'The microphone isn’t available (check the browser’s mic permission). Say it aloud anyway, then skip.'
              : 'This browser can’t score speech. Say it aloud for practice, then skip.'}</p>
          )}
          <button className="link-btn speak-skip" onClick={onSkip}>Skip this one</button>
        </div>
      )}
    </div>
  )
}

function Sentence({ ex, sel, setSel, locked }) {
  const used = new Set(sel)
  // Tiles fly between the bank and the answer line (FLIP: note where the tile was, let React move it,
  // then animate from the old spot to the new one).
  const bankEls = useRef({}), lineEls = useRef({}), flight = useRef(null)
  const from = (el, ti, to) => { if (el) flight.current = { ti, to, rect: el.getBoundingClientRect() } }
  useLayoutEffect(() => {
    const f = flight.current
    flight.current = null
    if (!f || matchMedia('(prefers-reduced-motion: reduce)').matches) return
    const el = (f.to === 'line' ? lineEls : bankEls).current[f.ti]
    if (!el?.animate) return
    const r = el.getBoundingClientRect()
    const dx = f.rect.left - r.left, dy = f.rect.top - r.top
    el.animate([
      { transform: `translate(${dx}px, ${dy}px) scale(1.06)`, zIndex: 5 },
      { transform: `translate(${dx * 0.35}px, ${dy * 0.35 - 10}px) scale(1.1)`, zIndex: 5, offset: 0.55 },
      { transform: 'none', zIndex: 5 },
    ], { duration: 280, easing: 'cubic-bezier(.2, .8, .2, 1)' })
  }, [sel])
  return (
    <div className="exercise">
      <h3>{ex.audio ? 'Build what you hear' : 'Translate this sentence'}</h3>
      {ex.audio ? <SpeakerButtons text={ex.zh.join('')} /> : <div className="prompt-en">“{ex.en}”</div>}
      <div className="answer-line">
        {sel.map((ti, n) => (
          <button key={ti} ref={el => { lineEls.current[ti] = el }} className="tile" disabled={locked}
            onClick={e => { from(e.currentTarget, ti, 'bank'); setSel(sel.filter((_, k) => k !== n)); sfx.tap() }}>{ex.bank[ti]}</button>
        ))}
      </div>
      <div className="bank">
        {ex.bank.map((t, ti) => (
          <button key={ti} ref={el => { bankEls.current[ti] = el }} className={`tile ${used.has(ti) ? 'used' : ''}`} disabled={locked || used.has(ti)}
            onClick={e => { from(e.currentTarget, ti, 'line'); setSel([...sel, ti]); speak(t, 1.1) }}>{t}</button>
        ))}
      </div>
    </div>
  )
}

function Match({ ex, onDone, onPair, showPinyin }) {
  const [left] = useState(() => shuffle(ex.words))
  const [right] = useState(() => shuffle(ex.words))
  const [pick, setPick] = useState(null) // { side, h }
  const [matched, setMatched] = useState([])
  const [flash, setFlash] = useState(null)
  const mistakes = useRef(0), slipped = useRef(new Set())

  function tap(side, h) {
    if (matched.includes(h)) return
    if (side === 'l') speak(h)
    if (!pick || pick.side === side) return setPick({ side, h })
    if (pick.h === h) {
      const m = [...matched, h]
      setMatched(m); onPair(h, true, null, slipped.current.has(h)); setPick(null)
      if (m.length === ex.words.length) onDone(mistakes.current)
    } else {
      mistakes.current++
      const [zh, en] = side === 'l' ? [h, pick.h] : [pick.h, h]
      onPair(zh, false, ex.words.find(w => w.h === en).e, slipped.current.has(zh))
      slipped.current.add(zh)
      setFlash([pick, { side, h }]); setPick(null)
      setTimeout(() => setFlash(null), 450)
    }
  }
  const cls = (side, h) =>
    matched.includes(h) ? 'done' : flash?.some(f => f.side === side && f.h === h) ? 'wrong' : pick?.side === side && pick.h === h ? 'selected' : ''

  return (
    <div className="exercise">
      <h3>Match the pairs</h3>
      <div className="match">
        <div>{left.map(w => (
          <button key={w.h} className={`option ${cls('l', w.h)}`} onClick={() => tap('l', w.h)}>
            <span className="opt-zh">{w.h}{showPinyin && <small>{w.p}</small>}</span>
          </button>))}</div>
        <div>{right.map(w => (
          <button key={w.h} className={`option ${cls('r', w.h)}`} onClick={() => tap('r', w.h)}>{w.e}</button>))}</div>
      </div>
    </div>
  )
}
