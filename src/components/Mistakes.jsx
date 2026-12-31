import { useMemo, useState } from 'react'
import { WORD_BY_ID } from '../data/index'
import { ENOUGH, SKILLS, SOURCES, mistakes, percent, total } from '../lib/answers'
import { ago } from '../lib/analytics'

const FOLD = 8

// "What you get wrong": every graded answer in the app, from lib/answers.js. Counts first tries only.
export default function Mistakes({ answers, onPractise }) {
  const [picked, setPicked] = useState('all')
  const [all, setAll] = useState(false)
  const everything = useMemo(() => mistakes(answers), [answers])
  const from = everything.sources.includes(picked) ? picked : 'all'
  const m = useMemo(() => (from === 'all' ? everything : mistakes(answers, from)), [everything, from])
  const words = m.missed.map(x => WORD_BY_ID[x.q]).filter(Boolean)
  const shown = all ? m.missed.slice(0, 100) : m.missed.slice(0, FOLD)

  return (
    <section className="panel mis">
      <h3>What you get wrong</h3>
      {!everything.n && !everything.missed.length ? (
        <p className="muted">Nothing recorded yet. From now on, every question you answer counts here: lessons, flash cards, stories, videos, texting, tests, characters.</p>
      ) : <>
        <div className="chips" role="group" aria-label="Where the answers came from">
          {['all', ...everything.sources].map(s => (
            <button key={s} className={`chip small ${from === s ? 'active' : ''}`} aria-pressed={from === s} onClick={() => { setPicked(s); setAll(false) }}>{s === 'all' ? 'Everything' : SOURCES[s]}</button>
          ))}
        </div>
        <p className="muted small mis-n">{from === 'chat' ? 'The corrections you got in texting. They have no percentage, because only mistakes are reported.'
          : <>{m.n} answer{m.n === 1 ? '' : 's'}, first tries only.{m.n < ENOUGH && ` Percentages appear after ${ENOUGH} answers of a kind.`}{['cards', 'deck'].includes(from) && ' Flash cards go by your own rating: “Again” is a miss.'}</>}</p>

        {m.n > 0 && (
          <div className="mis-cols">
            <Rates title="By skill" rows={Object.keys(SKILLS).filter(k => m.skills[k]).map(k => [SKILLS[k], m.skills[k]])} />
            <Rates title="By HSK level" rows={Object.keys(m.levels).sort().map(l => [`HSK ${l}`, m.levels[l]])} />
          </div>
        )}

        <div className="mis-head">
          <h4>Missed most</h4>
          {words.length > 0 && <button className="btn primary small" onClick={() => onPractise(words.slice(0, 20))}>◎ Practise {words.length === 1 ? 'this word' : `these ${Math.min(words.length, 20)} words`}</button>}
        </div>
        {!shown.length && <p className="muted">No mistakes here yet.</p>}
        <ul className="mis-list">{shown.map(x => <Item key={x.q} x={x} />)}</ul>
        {m.missed.length > FOLD && <button className="btn soft small" onClick={() => setAll(v => !v)}>{all ? 'Show fewer' : `Show ${Math.min(100, m.missed.length)}`}</button>}

        {from === 'all' && m.looked.length > 0 && (
          <div className="mis-looked">
            <h4>Looked up more than once</h4>
            <p className="muted small">Not mistakes, but words you had to check.</p>
            <div className="mis-words">{m.looked.slice(0, 20).map(([w, n]) => <span key={w}>{w} <small>×{n}</small></span>)}</div>
          </div>
        )}
      </>}
    </section>
  )
}

function Rates({ title, rows }) {
  return (
    <div>
      <h4>{title}</h4>
      {!rows.length && <p className="muted small">Not enough answers yet.</p>}
      {rows.map(([name, v]) => {
        const p = percent(v)
        return (
          <div key={name} className="mis-rate">
            <span>{name}</span>
            {p == null ? <i className="muted">Not enough answers yet</i> : <span className="skill-bar"><i className={p >= 85 ? 'solid' : ''} style={{ width: `${p}%` }} /></span>}
            {p != null && <b>{p}%</b>}
            <small className="muted">{total(v)}</small>
          </div>
        )
      })}
    </div>
  )
}

function Item({ x }) {
  const w = WORD_BY_ID[x.q]
  const chat = x.from.length === 1 && x.from[0] === 'chat'
  const homework = x.from.includes('homework') // sentences of the learner's own: there is no single right answer
  return (
    <li>
      <div className="mis-q"><b>{x.q}</b><small className="muted">{w ? `${w.p} · ${w.e}` : x.a ? (chat ? x.a : homework ? `Last correction: ${x.a}` : `Answer: ${x.a}`) : ''}</small></div>
      <div className="mis-said">
        {x.instead.slice(0, 3).map(([c, n]) => <span key={c}>{chat || homework ? 'You wrote' : 'You answered'} <b>{c}</b>{n > 1 && ` ×${n}`}</span>)}
        {x.dunno > 0 && <span>Didn’t know{x.dunno > 1 && ` ×${x.dunno}`}</span>}
      </div>
      <small className="muted mis-meta">{chat ? 'Corrected' : 'Missed'} {x.missed}{!chat && ` of ${x.tries}`} · {x.from.map(s => SOURCES[s]).join(', ')} · {ago((Date.now() - x.last) / 864e5)}</small>
    </li>
  )
}
