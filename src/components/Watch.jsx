import { useCallback, useEffect, useMemo, useRef, useState } from 'react'
import { TRACKS, TRACK_BY_ID, WORD_BY_ID } from '../data/index'
import MEDIA from '../data/media'
import Cinema from './Cinema'
import ClipQuiz from './ClipQuiz'
import './watch.css'

const KINDS = [['all', 'All'], ['video', 'Videos'], ['podcast', 'Podcasts'], ['channel', 'Channels'], ['show', 'Shows']]
const KIND_LABEL = { video: 'Video', podcast: 'Podcast', channel: 'Channel', show: 'Show' }
const SUBS = { zh: '中文 subs', 'zh+pinyin': '中文 + pinyin', 'zh+en': '中文 + English', none: 'Audio only' }
const PACE = { slow: 'Slow', natural: 'Natural speed', fast: 'Fast' }
const QUICK_MAX = 8 // minutes: "quick clip" and Shorts-feed cut-off
// Cartoons (genre: 'cartoon') get their own shelf with a chip per show; some play from Bilibili (platform: 'bilibili').
const isCartoon = m => m.genre === 'cartoon'
const SHOW_EN = { 小猪佩奇: 'Peppa Pig', 汪汪队: 'PAW Patrol', 超级飞侠: 'Super Wings', 熊出没: 'Boonie Bears', 喜羊羊: 'Pleasant Goat',
  猪猪侠: 'GG Bond', 非人哉: 'Fei Ren Zai', 时光代理人: 'Link Click', 罗小黑战记: 'Legend of Hei', 上美影经典: 'Classics', 中国奇谭: 'Chinese Folktales' }

const placedLevel = (state, trackId) => {
  const r = state?.placement?.[trackId]
  // Placement results store the level to study at as `study` (older shape: `level`).
  const l = Number(r?.study ?? r?.level)
  return Number.isFinite(l) && l > 0 ? l : null
}
// Native content runs hard, so "your level" = placed level up to one above it.
const matches = (item, lvl) => lvl != null && item.level >= lvl && item.level <= lvl + 1
const isQuick = m => m.kind === 'video' && (m.format === 'short' || (m.minutes || 99) <= QUICK_MAX)
const embedUrl = (id, autoplay) =>
  `https://www.youtube-nocookie.com/embed/${id}?rel=0&playsinline=1&modestbranding=1${autoplay ? '&autoplay=1' : ''}`

function shuffle(arr) {
  const a = arr.slice()
  for (let i = a.length - 1; i > 0; i--) {
    const j = Math.floor(Math.random() * (i + 1));
    [a[i], a[j]] = [a[j], a[i]]
  }
  return a
}

export default function Watch({ state, onAnswer, onAward, onLog, onAddReview }) {
  const active = TRACK_BY_ID[state?.track] ? state.track : 'all'
  const [track, setTrack] = useState(active)
  const [kind, setKind] = useState('all')
  const [mine, setMine] = useState(false)
  const [show, setShow] = useState('all') // cartoon shelf: one show or all
  const [toons, setToons] = useState(false) // "Cartoons" filter: show only the cartoon shelf
  const [away, setAway] = useState(null) // an external podcast/show/channel the learner just opened
  const [quiz, setQuiz] = useState(false) // "What did they say?"
  const [cinema, setCinema] = useState(null) // { items, start, autostart, label } while the player is open

  // Unplaced tracks fall back to the active track's level as a rough guide.
  const lvlFor = useCallback(
    id => placedLevel(state, id) ?? (active === 'all' ? null : placedLevel(state, active)),
    [state, active])
  const itemLevel = useCallback(it => lvlFor(track === 'all' ? it.tracks[0] : track), [lvlFor, track])
  const focusLevel = placedLevel(state, track === 'all' ? active : track)
  const anyPlaced = TRACKS.some(t => placedLevel(state, t.id) != null)

  const list = useMemo(() => {
    const items = MEDIA.filter(m =>
      (track === 'all' || m.tracks.includes(track)) && (kind === 'all' || m.kind === kind))
    const filtered = mine ? items.filter(it => matches(it, itemLevel(it))) : items
    // Level matches first, then the track's own items before cross-listed ones; otherwise keep curated order.
    const score = it => (matches(it, itemLevel(it)) ? 0 : 10) + (track === 'all' || it.tracks[0] === track ? 0 : 1)
    return filtered.map((it, i) => [it, i]).sort((a, b) => score(a[0]) - score(b[0]) || a[1] - b[1]).map(x => x[0])
  }, [track, kind, mine, itemLevel])

  // The cartoon shelf ignores the track filter (cartoons are browsed by show) but honours kind and "matches my level".
  const cartoonAll = useMemo(() => {
    const items = MEDIA.filter(m => isCartoon(m) && (kind === 'all' || kind === m.kind))
    const filtered = mine ? items.filter(it => matches(it, itemLevel(it))) : items
    const score = it => (matches(it, itemLevel(it)) ? 0 : 1)
    return filtered.map((it, i) => [it, i]).sort((a, b) => score(a[0]) - score(b[0]) || a[1] - b[1]).map(x => x[0])
  }, [kind, mine, itemLevel])
  const shows = [...new Set(cartoonAll.map(m => m.show))]
  const curShow = shows.includes(show) ? show : 'all'
  const cartoons = curShow === 'all' ? cartoonAll : cartoonAll.filter(m => m.show === curShow)

  const native = list.filter(m => m.audience !== 'learner' && !isCartoon(m))
  const quick = native.filter(isQuick)
  const longer = native.filter(m => m.kind === 'video' && !isQuick(m))
  const links = native.filter(m => m.kind !== 'video')
  const learner = list.filter(m => m.audience === 'learner')

  // The feed order is fixed when it opens (shuffled, level matches first) so it never jumps mid-session.
  const openFeed = () => {
    const pool = MEDIA.filter(m => isQuick(m) && !isCartoon(m) && m.audience !== 'learner' && (track === 'all' || m.tracks.includes(track)))
    const s = shuffle(pool)
    const items = [...s.filter(m => matches(m, itemLevel(m))), ...s.filter(m => !matches(m, itemLevel(m)))]
    setCinema({ items, start: 0, autostart: false, label: `Shorts · ${trackTitle}` })
  }
  const trackTitle = track === 'all' ? 'All tracks' : TRACK_BY_ID[track]?.title
  // Playing from the grid opens the same player, queued with the rest of that section.
  const play = (m, section, name) => setCinema({ items: section, start: Math.max(0, section.indexOf(m)), autostart: true, label: `${name} · ${trackTitle}` })

  const card = (m, k) => m.kind === 'video'
    ? <VideoCard key={m.id} m={m} k={k} lvl={itemLevel(m)}
        onPlay={() => isCartoon(m) ? setCinema({ items: cartoons, start: Math.max(0, cartoons.indexOf(m)), autostart: true, label: `Cartoons · ${curShow === 'all' ? 'All shows' : curShow}` })
          : isQuick(m) && m.audience !== 'learner' ? play(m, quick, 'Quick clips')
          : m.audience === 'learner' ? play(m, learner.filter(x => x.kind === 'video'), 'For learners') : play(m, longer, 'Longer watches')} />
    : <LinkCard key={m.id} m={m} k={k} lvl={itemLevel(m)} onOpen={() => setAway(m)} />

  return (
    <div className="watch page">
      <div className="page-head watch-head">
        <div>
          <h1>Watch &amp; Listen</h1>
          <p className="muted">
            Real Chinese entertainment: sketches, debates, explainers, vlogs and cartoons made for Chinese audiences.
            {focusLevel != null
              ? <> Items at <b>HSK {focusLevel}–{focusLevel + 1}</b> are marked ★.</>
              : <> Take a placement test to see what matches your level.</>}
          </p>
        </div>
        <button className="btn primary watch-shorts-btn" onClick={openFeed}>
          <span className="watch-shorts-icon" aria-hidden="true">▶</span> Shorts
        </button>
      </div>

      <button className="card watch-quiz" onClick={() => setQuiz(true)}>
        <span className="watch-quiz-icon" aria-hidden="true">听</span>
        <span><b>What did they say?</b><small className="muted">Hear a few seconds of a real video, then pick or type the line.</small></span>
        <span aria-hidden="true">→</span>
      </button>

      <div className="filters">
        <div className="chips">
          <button className={`chip ${track === 'all' && !toons ? 'active' : ''}`} onClick={() => { setTrack('all'); setToons(false) }}>All tracks</button>
          <button className={`chip watch-toons ${toons ? 'active' : ''}`} onClick={() => setToons(t => !t)}>
            <span className="chip-icon">动画</span>Cartoons
          </button>
          {TRACKS.map(t => (
            <button key={t.id} className={`chip ${track === t.id && !toons ? 'active' : ''}`} onClick={() => { setTrack(t.id); setToons(false) }}>
              <span className="chip-icon">{t.zh}</span>{t.title}
            </button>
          ))}
        </div>
        <div className="chips">
          {KINDS.map(([v, l]) => (
            <button key={v} className={`chip ${kind === v ? 'active' : ''}`} onClick={() => setKind(v)}>{l}</button>
          ))}
          <button className={`chip watch-mine ${mine ? 'active' : ''}`} onClick={() => setMine(m => !m)}
            disabled={!anyPlaced} title="Only show items at your placed level or one above">
            ★ Matches my level
          </button>
        </div>
      </div>

      {(toons ? cartoons.length === 0 : list.length === 0 && cartoons.length === 0) && <div className="card watch-empty muted">Nothing here yet. Try another filter.</div>}

      {!toons && <>
        <Section title="Quick clips" sub="Under 8 minutes, made for Chinese audiences" items={quick} render={card} />
        <Section title="Longer watches" sub="Explainers, vlogs, dramas: settle in" items={longer} render={card} />
      </>}
      <Section title="Cartoons 动画" sub="Official uploads: kids' classics for easy listening, plus animation made for teens and adults" items={cartoons} render={card}
        head={shows.length > 1 && (
          <div className="chips watch-shows">
            <button className={`chip ${curShow === 'all' ? 'active' : ''}`} onClick={() => setShow('all')}>All shows</button>
            {shows.map(sh => (
              <button key={sh} className={`chip ${curShow === sh ? 'active' : ''}`} onClick={() => setShow(sh)}>
                <span className="chip-icon">{sh}</span>{SHOW_EN[sh] || ''}
              </button>
            ))}
          </div>
        )} />
      {!toons && <>
        <Section title="Channels, podcasts & shows" sub="Follow for more" items={links} render={card} links />
        <Section title="Made for learners" sub="Slower, explained content" items={learner} render={card} small />
      </>}

      {cinema && <Cinema {...cinema} lvlOf={itemLevel} onAward={onAward} state={state} onAddReview={onAddReview} onClose={() => setCinema(null)} />}
      {quiz && <ClipQuiz state={state} level={focusLevel} onAnswer={onAnswer} onAward={onAward} onClose={() => setQuiz(false)} />}
      {away && (
        <div className="watch-away">
          <span>{away.kind === 'podcast' ? '🎧' : '🎬'} Back from <b>{away.title}</b>? Log the time for XP.</span>
          <button className="btn primary small" onClick={() => { onLog?.({ type: away.kind === 'podcast' ? 'listen' : 'watch', note: away.title, ref: away.id }); setAway(null) }}>Log it</button>
          <button className="icon-btn" onClick={() => setAway(null)} aria-label="Dismiss">✕</button>
        </div>
      )}
    </div>
  )
}

const FOLD = 6 // cards shown per shelf before "Show all"
function Section({ title, sub, items, render, links, small, head }) {
  const [all, setAll] = useState(false)
  if (!items.length) return null
  return (
    <section className={`watch-section ${small ? 'small' : ''}`}>
      <h2 className="watch-h">{title} <span className="muted">· {items.length}</span>{sub && <small className="muted">{sub}</small>}</h2>
      {head}
      <div className={`watch-grid ${links ? 'links' : ''}`}>{(all ? items : items.slice(0, FOLD)).map(render)}</div>
      {items.length > FOLD && <button className="btn soft small watch-more" onClick={() => setAll(v => !v)}>{all ? 'Show fewer' : `Show all ${items.length}`}</button>}
    </section>
  )
}

function Meta({ m, lvl }) {
  return (
    <div className="watch-meta">
      <span className={`level l${m.level}`}>HSK {m.level}{m.level >= 6 ? '+' : ''}</span>
      {matches(m, lvl) && <span className="watch-match">★ Your level</span>}
      {m.pace && <span className={`watch-pace ${m.pace}`}>{PACE[m.pace]}</span>}
      {SUBS[m.subtitles] && <span className="watch-subs">{SUBS[m.subtitles]}</span>}
      {m.kind !== 'video' && <span className="watch-kind">{KIND_LABEL[m.kind]}</span>}
      {m.audience === 'learner' && <span className="watch-kind">For learners</span>}
      <span className="watch-tracks">
        {m.tracks.map(t => TRACK_BY_ID[t] && (
          <span key={t} className="watch-dot" style={{ '--c': TRACK_BY_ID[t].color }} title={TRACK_BY_ID[t].title}>{TRACK_BY_ID[t].zh}</span>
        ))}
      </span>
    </div>
  )
}

function Words({ words }) {
  // Only show words that are still in the course (track data can change).
  const ws = (words || []).filter(h => WORD_BY_ID[h])
  if (!ws.length) return null
  return (
    <div className="watch-words" title="Course words this probably uses">
      {ws.map(h => <span key={h} className="watch-word" title={`${WORD_BY_ID[h].p} · ${WORD_BY_ID[h].e}`}>{h}</span>)}
    </div>
  )
}

const durLabel = m => m.format === 'short' ? 'Short' : m.minutes ? `${m.minutes} min` : null

function VideoCard({ m, k, lvl, onPlay }) {
  const hit = matches(m, lvl)
  return (
    <button className={`watch-card video ${hit ? 'hit' : ''}`} onClick={onPlay}
      style={{ '--accent': TRACK_BY_ID[m.tracks[0]]?.color, animationDelay: `${Math.min(k, 12) * 30}ms` }}>
      <div className="watch-thumb">
        {m.platform === 'bilibili'
          ? <img src={m.thumb} alt="" loading="lazy" referrerPolicy="no-referrer" />
          : <img src={`https://i.ytimg.com/vi/${m.youtubeId}/hqdefault.jpg`} alt="" loading="lazy" />}
        <span className="watch-play" aria-hidden="true">▶</span>
        {m.platform === 'bilibili' && <span className="watch-platform" title="Plays from Bilibili">bilibili</span>}
        {durLabel(m) && <span className={`watch-dur ${m.format === 'short' ? 'short' : ''}`}>{durLabel(m)}</span>}
      </div>
      <div className="watch-body">
        <div className="watch-topic">{m.topic}</div>
        <div className="watch-title">{m.title}</div>
        <div className="watch-creator muted">{m.creator}</div>
        <Meta m={m} lvl={lvl} />
        <div className="watch-why">{m.why}</div>
        <Words words={m.words} />
      </div>
    </button>
  )
}

function LinkCard({ m, k, lvl, onOpen }) {
  const hit = matches(m, lvl)
  const icon = { channel: '频', podcast: '听', show: '剧' }[m.kind] || '看'
  return (
    <a className={`watch-card link ${hit ? 'hit' : ''}`} href={m.url} target="_blank" rel="noopener noreferrer" onClick={onOpen}
      style={{ '--accent': TRACK_BY_ID[m.tracks[0]]?.color, animationDelay: `${Math.min(k, 12) * 30}ms` }}>
      <div className="watch-body">
        <div className="watch-link-head">
          <span className="watch-icon">{icon}</span>
          <div>
            <div className="watch-title">{m.title} <span className="watch-ext">↗</span></div>
            <div className="watch-creator muted">{m.kind === 'show' ? m.creator : m.topic}</div>
          </div>
        </div>
        <Meta m={m} lvl={lvl} />
        <div className="watch-why">{m.why}</div>
      </div>
    </a>
  )
}
