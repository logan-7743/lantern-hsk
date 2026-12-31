import { useEffect, useReducer, useRef, useState } from 'react'
import { MAX_LEN, SENTENCES, bare, draftOf, handIn, handInOf, lastTry, marked, problemWith, redoOf, startAgain, waiting, write } from '../lib/homework'
import { RIGHT, WRONG, answered } from '../lib/answers'
import { speak } from '../lib/speech'

const XP_HAND_IN = 5, XP_RIGHT = 3

// Checks in progress and why the last one failed: { [point|hand-in]: 'busy' | message }. It lives outside the page, so a check
// that is still running when the learner leaves is saved when it arrives, and is not started twice when they come back.
const checks = new Map(), watchers = new Set()
const setCheck = (k, v) => { v ? checks.set(k, v) : checks.delete(k); watchers.forEach(f => f()) }

async function ask(point, sentences) {
  if (!navigator.onLine) throw new Error('You’re offline.')
  let res
  try {
    res = await fetch('/api/homework', { method: 'POST', headers: { 'content-type': 'application/json' }, body: JSON.stringify({ point, sentences }), signal: AbortSignal.timeout?.(60000) })
  } catch { throw new Error('The AI teacher could not be reached.') }
  const body = await res.json().catch(() => null)
  if (res.status === 401) throw new Error('The AI teacher needs you to be signed in.')
  if (res.status === 402) throw new Error(body?.message || 'The AI allowance for this month is used up.')
  if (res.status === 429) throw new Error('That was a lot of checks in a short time. Give it a while.')
  if (!res.ok || !Array.isArray(body?.results) || body.results.length !== sentences.length) throw new Error('The AI teacher could not check this right now.')
  return body.results.map(r => ({ ok: r.uses === true && r.grammatical === true, uses: r.uses === true, gram: r.grammatical === true, better: r.corrected, why: r.reason }))
}

export default function Homework({ g, rec, onChange, onAward }) {
  const [, refresh] = useReducer(n => n + 1, 0)
  useEffect(() => { watchers.add(refresh); return () => { watchers.delete(refresh) } }, [])
  const [writing, setWriting] = useState(false) // a new, still empty homework was asked for
  const [problem, setProblem] = useState(null)
  const [warned, setWarned] = useState(null) // the sentences that were already asked about: the pattern was not found in them
  const boxes = useRef([]), top = useRef()
  const tries = rec?.tries || [], last = lastTry(rec), draft = draftOf(rec)
  const open = !last || writing || rec.redo || draft.some(s => s.trim())
  const before = open && rec?.redo ? last : null
  const filled = draft.filter(s => s.trim()).length
  const key = t => `${g.id}|${t.t}`

  // Saves first, then checks: whatever happens to the check, the sentences are kept.
  async function check(t, extra = 0) {
    const k = key(t), todo = waiting(t)
    if (!todo.length || checks.get(k) === 'busy') return
    setCheck(k, 'busy')
    try {
      const results = await ask(g.id, todo.map(x => x.zh))
      onChange(r => marked(r, t.t, results))
      results.forEach((r, i) => answered({ s: 'homework', k: 'grammar', v: 'own', q: g.title, o: r.ok ? RIGHT : WRONG, c: todo[i].zh, a: r.better, l: g.level, n: t.redo }))
      const right = results.filter(r => r.ok).length
      onAward(right * XP_RIGHT, { kind: 'homework', label: 'Grammar homework', track: g.track, n: results.length, acc: right / results.length, toastXp: right * XP_RIGHT + extra })
      setCheck(k, null)
    } catch (e) { setCheck(k, e.message) }
  }

  function submit() {
    const p = problemWith(draft, g.examples.map(e => e[0]), before)
    setProblem(p)
    if (p) return
    const missing = draft.map((s, i) => (g.uses.test(s) ? 0 : i + 1)).filter(Boolean), text = draft.join('|')
    if (missing.length && warned !== text) { setWarned(text); setProblem(`I can’t find the pattern in sentence ${missing.join(' and ')}. If you’re sure, hand it in anyway.`); return }
    const t = handInOf(rec), extra = !t.redo && (!last || last.c) ? XP_HAND_IN : 0
    onChange(r => handIn(r, t))
    setWriting(false); setWarned(null); setProblem(null)
    if (extra) onAward(extra, { quiet: true, kind: 'homework', label: 'Grammar homework', track: g.track })
    check(t, extra)
    requestAnimationFrame(() => top.current?.scrollIntoView({ block: 'start', behavior: 'smooth' }))
  }
  const again = fn => { setProblem(null); setWarned(null); onChange(fn); requestAnimationFrame(() => boxes.current.find(Boolean)?.focus()) }

  const old = tries.filter(t => open || t !== last).reverse()
  const card = t => <HandIn key={t.t} t={t} g={g} check={checks.get(key(t))} onCheck={() => check(t)} />
  return (
    <section className="panel gr-hw" aria-labelledby="gr-3" ref={top}>
      <h2 id="gr-3"><i>3</i> Homework</h2>
      {open ? <>
        <p className="muted">{before ? 'Fix the sentences that were marked. The ones that were right stay as they are.' : `Write ${SENTENCES} sentences of your own with this pattern. An AI teacher checks each one.`}</p>
        {draft.map((s, i) => {
          const was = before?.items[i]
          if (was?.ok && bare(was.zh) === bare(s)) return <div key={i} className="gr-kept"><small className="muted">Sentence {i + 1}</small><p className="zh"><span aria-label="Right">✓</span>{was.zh}</p></div>
          return (
            <label key={i} className="gr-box">
              <span className="small muted">Sentence {i + 1}</span>
              <textarea ref={el => { boxes.current[i] = el }} className="text-in zh-in" rows={2} value={s} maxLength={MAX_LEN} lang="zh-CN"
                autoCapitalize="off" autoCorrect="off" autoComplete="off" spellCheck={false} placeholder={i ? '' : 'Use your Chinese (pinyin) keyboard…'}
                onChange={e => { setProblem(null); const v = e.target.value.replace(/\n/g, ' '); onChange(r => write(r, i, v)) }}
                onKeyDown={e => {
                  // One sentence per box: Enter goes to the next one, except the Enter that confirms a Chinese keyboard's suggestion.
                  if (e.key !== 'Enter' || e.nativeEvent.isComposing || e.keyCode === 229) return
                  e.preventDefault()
                  if (!e.repeat) boxes.current.slice(i + 1).find(Boolean)?.focus()
                }} />
              {was?.why && !was.ok && <span className="gr-why">{was.why}</span>}
            </label>
          )
        })}
        {problem && <p className="gr-problem" role="alert">{problem}</p>}
        <div className="gr-actions">
          <button className="btn primary" disabled={filled < SENTENCES} onClick={submit}>{warned === draft.join('|') ? 'Hand in anyway' : 'Hand in'}</button>
          <small className="muted">{filled < SENTENCES ? `${filled} of ${SENTENCES} written. ` : ''}{filled > 0 && 'Your draft is saved.'}</small>
        </div>
      </> : <>
        {card(last)}
        <div className="gr-actions">
          {last.c && !last.items.every(x => x.ok) && <button className="btn primary" onClick={() => again(r => redoOf(r))}>↺ Fix the marked ones</button>}
          <button className="btn soft" onClick={() => { setWriting(true); again(r => startAgain(r)) }}>Write three more</button>
        </div>
      </>}
      {old.length > 0 && <details className="gr-old"><summary>Handed in before ({old.length})</summary>{old.map(card)}</details>}
    </section>
  )
}

const when = t => new Date(t).toLocaleDateString('en-GB', { day: 'numeric', month: 'short', year: 'numeric' })

function HandIn({ t, g, check, onCheck }) {
  const right = t.items.filter(x => x.ok).length, busy = check === 'busy'
  return (
    <article className="gr-try">
      <div className="gr-try-head" role="status">
        <b>{t.c ? (right === t.items.length ? '✓ All correct. 很好!' : `${right} of ${t.items.length} correct`) : busy ? 'The AI teacher is reading…' : 'Not checked yet'}</b>
        <small className="muted">{when(t.t)}{t.redo && ' · second go'}</small>
      </div>
      {!t.c && !busy && (
        <div className="gr-unchecked">
          <p>{check ? `${check} ` : ''}Your sentences are saved, and nothing has been marked wrong. Below is only a quick look for the pattern, not a check of your grammar.</p>
          <button className="btn soft small" onClick={onCheck}>↻ {check ? 'Try again' : 'Check them now'}</button>
        </div>
      )}
      <ol>
        {t.items.map((x, i) => (
          <li key={i} className={x.ok === undefined ? '' : x.ok ? 'ok' : 'bad'}>
            <p className="zh">{x.ok !== undefined && <span className="gr-mark" aria-label={x.ok ? 'Right' : 'Needs work'}>{x.ok ? '✓' : '✕'}</span>}{x.zh}</p>
            {x.ok === undefined && !busy && <small className="muted">{g.uses.test(x.zh) ? 'The pattern is there.' : 'I can’t find the pattern in this one. It may still be fine.'}</small>}
            {x.ok === false && <small className="gr-parts">Pattern {x.uses ? '✓' : '✕'} · Grammar {x.gram ? '✓' : '✕'}</small>}
            {x.better && bare(x.better) !== bare(x.zh) && <p className="gr-better"><small>{x.ok ? 'More natural' : 'Corrected'}</small><span className="zh">{x.better}</span>
              <button className="gr-play" onClick={() => speak(x.better)} aria-label={`Play: ${x.better}`}>🔊</button></p>}
            {x.why && <p className="gr-reason">{x.why}</p>}
          </li>
        ))}
      </ol>
    </article>
  )
}
