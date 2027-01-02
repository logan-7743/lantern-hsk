import { Suspense, lazy, useEffect, useMemo, useRef, useState } from 'react'
import { loadScreen } from './lib/load'
import { LESSON_BY_ID, ALL_WORDS, WORD_BY_ID, TRACKS, TRACK_BY_ID, lessonsFor, unitsFor, UNIQUE_WORDS } from './data/index'
import { load, save, STORE_KEY, recordAnswer, rateItem, gradeCard, addActivity, finishSession, dueWords, liveStreak, studyStats, today, resetProgress, addToReview, addToVideoDeck } from './lib/store'
import { videoCard, inReview } from './components/SmartSubs'
import Lookup from './components/Lookup'
import { buildLesson, buildTestOut, buildSmart, buildStoryDictation, buildGrammar, FOCUS_MODES, PASS_MARK } from './lib/exercises'
import { storyVoiceRoles } from './lib/voices'
import Insights from './components/Insights'
import Watch from './components/Watch'
import Review from './components/Review'
import LogStudy from './components/LogStudy'
import Theater from './components/Theater'
import { FeedbackSheet, FeedbackPage } from './components/Feedback'
import { deviceId, pushPull, syncEnabled, lastSyncedAt, hosted, askSignOut } from './lib/sync'
import { setRate, setPreferredVoice, speak } from './lib/speech'
import { answered, addAnswer, entryOf, onAnswered } from './lib/answers'
import { GAME_KEY, addGameAnswers, takeGameAnswers } from './lib/game'
import { setSfx } from './lib/sfx'
import { BackGuard, LeaveDialog, firstView, goTo, useViewHistory } from './lib/nav'
import Home, { trackStatus } from './components/Home'
import Lesson from './components/Lesson'
import Words from './components/Words'
import Grammar from './components/Grammar'
import { drilled } from './lib/homework'
import Characters from './components/Characters'
import { answerRadical } from './lib/radicals'
import { answerWriting } from './lib/writing'
import { flashXp } from './components/Flashcards'
import Progress from './components/Progress'
import Settings from './components/Settings'
import { StoryList, StoryPlayer } from './components/Stories'
import { PlacementPage, PlacementTest } from './components/Placement'
import { MobileHeader, MobileTabBar } from './components/MobileNav'
import { CHAPTER_BY_ID } from './data/books/index'
import { ChatList, ChatSession, chatXp } from './components/Chat'
import Welcome, { Opening, isNew } from './components/Welcome'
import { DONE_KEY, finishStep, sendToGame, takeGameRounds } from './lib/stations'

// A unit's scene and its characters (Learn path) load when first opened.
const SceneWatch = lazy(() => loadScreen(() => import('./components/SceneWatch')))
const UnitChars = lazy(() => loadScreen(() => import('./components/UnitChars')))

const NAV = [
  ['home', '学', 'Learn'], ['review', '复', 'Review'], ['placement', '测', 'Placement'], ['stories', '书', 'Stories'], ['chat', '聊', 'Texting'], ['theater', '影', 'Theater'], ['watch', '看', 'Watch & Listen'], ['game', '拳', 'Game'], ['words', '字', 'Words'], ['grammar', '语', 'Grammar'], ['characters', '网', 'Characters'],
  ['insights', '析', 'Insights'], ['progress', '进', 'Progress'], ['feedback', '记', 'Feedback'], ['settings', '设', 'Settings'],
]

const VIEWS = NAV.map(n => n[0]).filter(v => v !== 'game') // the game is a page of its own (public/game)
// What leaving halfway costs, per activity.
const LEAVE = {
  session: ['Leave this lesson?', 'Your answers so far still count toward your review schedule, but you won’t get this lesson’s XP.'],
  placing: ['Leave the placement test?', 'You won’t get a result, and the test starts from the beginning next time.'],
  chat: ['Leave this conversation?', 'It won’t be graded or saved.'],
  story: ['Leave this story?', 'You won’t get its XP, and it starts from the beginning next time.'],
  step: ['Leave this step?', 'It stays open on the path, so you can come back to it.'],
}

export default function App() {
  const [state, setState] = useState(load)
  const [view, showView] = useState(() => firstView(VIEWS))
  const [session, setSession] = useState(null) // { target, title, exercises, passMark?, accent }
  const [story, setStory] = useState(null)
  const [chat, setChat] = useState(null) // texting simulator: the situation being played
  const [placing, setPlacing] = useState(null) // track id
  const [step, setStep] = useState(null) // a unit's scene or characters step: { step, unit }
  const [point, setPoint] = useState(null) // Grammar page: the open grammar point
  const [logging, setLogging] = useState(null) // preset for the Log study dialog
  const [toast, setToast] = useState(null) // { xp, label, k }
  const [noting, setNoting] = useState(false) // feedback sheet open
  const [checked, setChecked] = useState(!syncEnabled()) // the first sync has finished, so an empty copy really is a new account
  const [reached, setReached] = useState(false) // …and it reached the cloud
  const [leaving, setLeaving] = useState(false) // the "Leave this lesson?" question is open
  const setView = v => { if (v === 'game') { save(stateRef.current); location.href = '/game/index.html'; return } goTo(v); setPoint(null); showView(v) }
  useViewHistory(VIEWS, showView)
  // The open activity reports what leaving would cost: { ask: true } mid-way, { finish } once it is over and only needs saving.
  const cost = useRef(null)
  const onCost = c => { cost.current = c }
  const open = session ? 'session' : placing ? 'placing' : story ? 'story' : chat ? 'chat' : step ? 'step' : null
  const closeAll = () => { cost.current = null; setLeaving(false); setSession(null); setPlacing(null); setStory(null); setChat(null); setStep(null) }
  // ✕, Esc and the browser's Back button all come here. false = still open.
  const leave = () => {
    if (cost.current?.finish) { cost.current.finish(); return }
    if (cost.current?.ask) { setLeaving(true); return false }
    closeAll()
  }
  const cover = open && <>
    <BackGuard onBack={leave} />
    {leaving && <LeaveDialog title={LEAVE[open][0]} body={LEAVE[open][1]} onStay={() => setLeaving(false)} onLeave={closeAll} />}
  </>
  const [sync, setSync] = useState({ status: syncEnabled() ? 'syncing' : 'off', at: lastSyncedAt() })

  // Every graded answer in the app lands here (see lib/answers.js).
  useEffect(() => onAnswered(a => {
    const e = entryOf({ l: WORD_BY_ID[a.q]?.level, ...a }, deviceId())
    setState(s => addAnswer(s, e))
  }), [])

  // Words answered in the game: taken in when the app opens, when Back returns to it, and when another tab plays (lib/game.js).
  useEffect(() => {
    const take = () => {
      const got = takeGameAnswers(); if (got.length) setState(s => addGameAnswers(s, got, deviceId()))
      // Rounds a unit sent you to play (lib/stations.js): tick that step on the path.
      const rounds = takeGameRounds(); if (rounds.length) setState(s => rounds.reduce((x, r) => finishStep(x, r.id, r.of ? r.n / r.of : 1, r.t), s))
    }
    const other = e => { if ((e.key === GAME_KEY || e.key === DONE_KEY) && e.newValue) take() }
    take()
    window.addEventListener('pageshow', take); window.addEventListener('storage', other)
    return () => { window.removeEventListener('pageshow', take); window.removeEventListener('storage', other) }
  }, [])

  useEffect(() => save(state), [state])
  // Another open Lantern tab saved: adopt its progress instead of overwriting it with this tab's stale copy.
  useEffect(() => {
    const h = e => { if (e.key === STORE_KEY && e.newValue) setState(load()) }
    window.addEventListener('storage', h)
    return () => window.removeEventListener('storage', h)
  }, [])
  // Cloud sync (Neon via /api/state): shortly after any change, when the app comes back to the foreground,
  // when the network returns, and every couple of minutes while open.
  const stateRef = useRef(state); stateRef.current = state
  const syncing = useRef(false), again = useRef(false), synced = useRef(null)
  async function runSync() {
    if (!syncEnabled()) return setSync({ status: 'off', at: 0 })
    if (syncing.current) { again.current = true; return }
    syncing.current = true
    setSync(x => ({ ...x, status: 'syncing' }))
    const r = await pushPull(stateRef.current)
    if (r.reconcile) setState(cur => (synced.current = r.reconcile(cur)))
    setSync({ status: r.status, at: lastSyncedAt() })
    setChecked(true); if (r.status === 'ok') setReached(true)
    syncing.current = false
    if (again.current) { again.current = false; runSync() }
  }
  useEffect(() => {
    if (state === synced.current) return
    const t = setTimeout(runSync, 2500)
    return () => clearTimeout(t)
  }, [state])
  useEffect(() => {
    runSync()
    const vis = () => document.visibilityState === 'visible' ? runSync() : synced.current !== stateRef.current && runSync()
    const iv = setInterval(() => document.visibilityState === 'visible' && runSync(), 120000)
    document.addEventListener('visibilitychange', vis)
    window.addEventListener('online', runSync)
    return () => { clearInterval(iv); document.removeEventListener('visibilitychange', vis); window.removeEventListener('online', runSync) }
  }, [])
  useEffect(() => { setRate(state.settings.rate); setSfx(state.settings.sound); setPreferredVoice(state.settings.voice) }, [state.settings.rate, state.settings.sound, state.settings.voice])
  useEffect(() => {
    const apply = () => {
      const dark = state.settings.theme === 'dark' || (state.settings.theme === 'system' && matchMedia('(prefers-color-scheme: dark)').matches)
      document.documentElement.dataset.theme = dark ? 'dark' : 'light'
    }
    apply()
    const mq = matchMedia('(prefers-color-scheme: dark)')
    mq.addEventListener('change', apply)
    return () => mq.removeEventListener('change', apply)
  }, [state.settings.theme])

  const track = TRACK_BY_ID[state.track] || TRACKS[0]
  const mode = FOCUS_MODES.find(m => m.id === state.mode) || FOCUS_MODES[0]

  // Linear unlocking *within* a track; tracks are independent of each other.
  const isUnlocked = id => {
    const ls = lessonsFor(LESSON_BY_ID[id].track)
    const i = ls.findIndex(l => l.id === id)
    return i === 0 || !!state.completed[ls[i - 1].id] || !!state.completed[id]
  }
  const trackWordIds = useMemo(() => new Set(ALL_WORDS.filter(w => w.track === track.id).map(w => w.h)), [track.id])
  const due = dueWords(state, trackWordIds)
  const seen = Object.keys(state.words).filter(id => trackWordIds.has(id))

  // What a lesson reviews on the way: a few words that are due at the start of a Learn lesson, and for the unit review
  // every word of the track studied before this unit, for Smart review to choose from.
  function reviewFor(l) {
    const inTrack = ALL_WORDS.filter(w => w.track === l.track), ids = new Set(inTrack.map(w => w.h))
    const before = unitsFor(l.track).slice(0, l.unit.index).map(u => u.id)
    return {
      due: dueWords(state, ids).map(id => WORD_BY_ID[id]),
      earlier: inTrack.filter(w => before.includes(w.unit) && state.words[w.h]),
      stats: state.words,
    }
  }
  function startLesson(l) {
    setSession({
      from: 'lesson', level: l.unit.level, target: { lessonId: l.id, mode: mode.id, track: l.track }, accent: TRACK_BY_ID[l.track].color,
      title: `${l.unit.title} · ${l.title} · ${mode.label}`,
      exercises: buildLesson(l, mode.id, state.ratings, reviewFor(l)),
    })
  }
  // Smart session: analytics pick the words that need work and the exercise that targets each weakness.
  function startSmart(words, title, trackId = null) {
    const { exercises } = buildSmart(words, state.words, mode.id, 10, state.ratings)
    if (!exercises.length) return
    setSession({
      from: 'smart', target: { mode: mode.id, kind: 'smart', track: trackId }, accent: trackId ? TRACK_BY_ID[trackId].color : '#5b5bd6',
      title: `${title} · ${mode.label}`, exercises,
    })
  }
  function startPractice() {
    startSmart(seen.map(id => WORD_BY_ID[id]).filter(Boolean), `${track.title} · Smart review`, track.id)
  }
  // Test out of every unfinished unit up to and including `unit`.
  function startTestOut(unit) {
    const units = unitsFor(unit.track)
    const upTo = units.slice(0, units.findIndex(u => u.id === unit.id) + 1)
    const pending = upTo.filter(u => !lessonsFor(u.track).filter(l => l.unit.id === u.id).every(l => state.completed[l.id]))
    const lessonIds = pending.flatMap(u => [`${u.id}-1`, `${u.id}-2`, `${u.id}-3`])
    setSession({
      from: 'test', level: unit.level, target: { testOut: lessonIds, mode: mode.id, track: unit.track }, accent: TRACK_BY_ID[unit.track].color, passMark: PASS_MARK,
      title: `Test out · ${pending.map(u => u.title).join(', ')}`,
      exercises: buildTestOut(pending, mode.id),
    })
  }
  // Story dictation: hear each line in the story's own voices and type all of it.
  function startStoryDictation(st) {
    setStory(null)
    setSession({
      from: 'dictation', level: st.level, target: { mode: 'transcribe', kind: 'dictation', track: st.track }, accent: TRACK_BY_ID[st.track].color,
      title: `${st.title} · 听写 Dictation`, exercises: buildStoryDictation(st, storyVoiceRoles(st)), story: st,
    })
  }
  const setHomework = (id, fn) => setState(s => ({ ...s, homework: { ...s.homework, [id]: fn(s.homework?.[id] || {}) } }))
  // Grammar drill for one grammar point (Grammar page).
  function startGrammar(g, step) {
    setSession({
      from: 'grammar', level: g.level, step, target: { mode: 'mixed', kind: 'grammar', track: g.track, point: g.id }, accent: TRACK_BY_ID[g.track].color,
      title: `语法 · ${g.title}`, exercises: buildGrammar(g),
    })
  }
  // XP for anything that builds your Chinese outside lessons: watching, listening, logged study.
  // entry.quiet: save without a toast (e.g. periodic watch-time saves); entry.toastXp: total to show.
  function award(xp, entry) {
    const { quiet, toastXp, ...rest } = entry
    if (xp > 0) setState(s => addActivity(s, xp, rest))
    if (!quiet && (toastXp ?? xp) > 0) setToast({ xp: toastXp ?? xp, label: rest.label, k: Date.now() })
  }
  useEffect(() => { if (!toast) return; const t = setTimeout(() => setToast(null), 3200); return () => clearTimeout(t) }, [toast])
  // "+ Review" on a looked-up or subtitle word: course words get scheduled (due now, ungraded); others go to the "Saved words" deck.
  function addReview(tok, line) {
    setState(s => (WORD_BY_ID[tok.t] ? addToReview(s, tok.t) : addToVideoDeck(s, videoCard(tok, line))))
    setToast({ xp: 0, label: `${tok.t} added to Review${WORD_BY_ID[tok.t] ? '' : ' · Saved words deck'}`, k: Date.now() })
  }
  // A finished flashcard session counts toward XP and the streak.
  // Flashcard XP arrives every 10 cards (quiet) and once more on close (with a toast of the session total).
  const flashcardsDone = (xp, { n, ...entry }) =>
    award(xp, { kind: 'flashcards', label: `Flashcards · ${n} card${n > 1 ? 's' : ''}`, n, ...entry })
  const done = (target, xp, acc, info) => setState(s => finishSession(s, target, xp, acc, info))
  // One of a unit's other steps on the path (lib/stations.js).
  const stepDone = (id, score) => setState(s => finishStep(s, id, score))
  function startStep(st, unit) {
    if (st.kind === 'grammar') startGrammar(st.point, st.id)
    else if (st.kind === 'story') setStory({ ...st.story, step: st.id })
    else if (st.kind === 'book') setStory({ ...st.chapter, step: st.id, next: null }) // as a step it ends back on the path
    else if (st.kind === 'chat') setChat({ ...st.chat, step: st.id })
    else if (st.kind === 'game') { save(stateRef.current); sendToGame(st, unit) }
    else setStep({ step: st, unit })
  }
  function afterFirstChat(next) {
    setChat(null)
    const lesson = trackStatus(state, state.track).next
    if (next === 'placement') setPlacing(state.track)
    else if (next === 'lesson' && lesson) startLesson(lesson)
  }
  const set = patch => setState(s => ({ ...s, ...patch }))
  const openNotes = (state.feedback || []).filter(n => !n.deleted && !n.done).length
  const saveNote = n => setState(s => ({ ...s, feedback: [n, ...(s.feedback || []).filter(x => x.id !== n.id)] }))
  // What was on screen when a note was jotted, so it makes sense later.
  const where = step ? `${step.unit.title} · ${step.step.kind}` : session ? `Lesson · ${session.title}` : placing ? `Placement · ${TRACK_BY_ID[placing].title}` : story ? `Story · ${story.title}` : chat ? `Texting · ${chat.title}`
    : (NAV.find(n => n[0] === view)?.[2] ?? view)
  const notes = (
    <>
      {/* Pages have "Leave a note" in the sidebar or the More sheet; activities get a small corner button. */}
      {open && <button className="fb-fab in-session" onClick={() => setNoting(true)} title="Leave a note" aria-label="Leave a note">✎</button>}
      {noting && <FeedbackSheet where={where} onSave={n => { saveNote(n); setToast({ xp: 0, label: 'Thanks! Note sent', k: Date.now() }) }} onClose={() => setNoting(false)}
        // During a lesson the link would leave it, so it is only offered on the pages.
        openNotes={openNotes} onList={!open && view !== 'feedback' ? () => { setNoting(false); setView('feedback') } : null} />}
      <Lookup inReview={t => inReview(state, t)} onAdd={addReview} />
      {toast && <div key={toast.k} className="xp-toast">{toast.xp > 0 ? <b>+{toast.xp} XP</b> : <b>✓</b>}<span>{toast.label}</span></div>}
    </>
  )

  if (session) {
    return (<>
      <Lesson
        key={session.title + session.exercises[0]?.key}
        from={session.from} level={session.level} title={session.title} exercises={session.exercises} story={session.story} accent={session.accent} passMark={session.passMark}
        showPinyin={state.showPinyin} autoplay={state.settings.autoplay}
        accepted={state.accepted || {}}
        onAccept={(target, answer) => setState(s => ({ ...s, accepted: { ...s.accepted, [target]: [...new Set([...(s.accepted?.[target] || []), answer])] } }))}
        onAnswer={(id, ok, meta) => setState(s => recordAnswer(s, id, ok, meta))}
        ratings={state.ratings} onRate={(item, r, ex) => setState(s => rateItem(s, item, r, { k: ex.type, unit: ex.word?.unit || session.title.split(' · ')[0] }))}
        onQuit={leave} onCost={onCost}
        onFinish={(xp, acc, passed, info) => { if (session.step) stepDone(session.step, acc); if (session.target.point) setHomework(session.target.point, r => drilled(r, acc)); done({ ...session.target, passed }, xp, acc, info); setSession(null) }}
      />{notes}{cover}</>
    )
  }
  if (placing) {
    return (<>
      <PlacementTest
        trackId={placing} autoplay={state.settings.autoplay}
        onQuit={leave} onCost={onCost}
        onDone={r => { setState(s => addActivity({ ...s, placement: { ...s.placement, [placing]: r } }, 20, { kind: 'placement', label: `Placement test · ${TRACK_BY_ID[placing].title}`, track: placing })); setToast({ xp: 20, label: 'Placement test', k: Date.now() }); setPlacing(null); setView('placement') }}
      />{notes}{cover}</>
    )
  }
  if (chat) {
    return (<>
      <ChatSession
        key={chat.id} scenario={chat}
        onQuit={leave} onCost={onCost}
        onNext={chat.short ? afterFirstChat : undefined}
        // Graded: keep the scores (Texting page, Insights report) and count it toward XP and the streak.
        onDone={({ fixes, ...r }) => {
          setState(s => addActivity({ ...s, chats: [...(s.chats || []), r].slice(-60) }, chatXp(r.overall), { kind: 'chat', label: `Texting · ${r.title}`, track: chat.track, acc: r.overall / 100, n: r.n, dur: r.dur }))
          fixes.forEach(answered)
          if (chat.step) stepDone(chat.step, r.overall / 100)
          setToast({ xp: chatXp(r.overall), label: 'Texting simulation', k: Date.now() })
        }}
      />{notes}{cover}</>
    )
  }
  if (story) {
    return (<>
      <StoryPlayer
        key={story.id} story={story} showPinyin={state.showPinyin} autoplay={state.settings.autoplay}
        onQuit={leave} onCost={onCost}
        onFinish={(xp, acc) => { done({ storyId: story.id }, xp, acc); if (story.step) stepDone(story.step, acc); setStory(null) }}
        onDictate={() => startStoryDictation(story)}
        onNext={story.next ? (xp, acc) => { done({ storyId: story.id, track: story.track }, xp, acc); setStory(CHAPTER_BY_ID[story.next]); window.scrollTo(0, 0) } : undefined}
      />{notes}{cover}</>
    )
  }

  if (step) {
    const { step: st, unit } = step, onAnswer = (id, ok, meta) => setState(s => recordAnswer(s, id, ok, meta))
    return (<>
      <Suspense fallback={<div className="th3d-boot"><span>{TRACK_BY_ID[unit.track].zh}</span></div>}>
        {st.kind === 'watch'
          ? <SceneWatch scene={st.scene} state={state} onQuit={leave} onAnswer={onAnswer} onAddReview={addReview}
              onDone={(xp, acc) => { setState(s => finishStep(finishSession(s, { kind: 'theater', track: unit.track }, xp, acc), st.id, acc)); setStep(null) }} />
          : <UnitChars unit={unit} chars={st.chars} state={state} onQuit={leave}
              onWrite={(c, ok) => setState(s => ({ ...s, writing: answerWriting(s.writing, c, ok) }))}
              onDone={(n, of) => { stepDone(st.id, n / of); award(2 * of + 2 * n, { kind: 'writing', label: 'Writing practice', n: of, acc: n / of, track: unit.track }) }}
              onMap={() => { closeAll(); setView('characters') }} />}
      </Suspense>{notes}{cover}</>
    )
  }

  // A brand-new account starts with a short text conversation instead of an empty dashboard.
  if (isNew(state) && !checked) return <Opening />
  if (isNew(state) && (reached || !syncEnabled())) {
    const seen = (pick, track = 'food') => set({ track, welcome: { pick, t: Date.now() } }) // a track that opens at the right level
    return <Welcome onPick={f => { seen(f.pick, f.track); setChat({ ...f.chat, after: f.after }) }} onSkip={() => seen('skip')} />
  }

  const todayXp = state.dailyXp[today()] ?? 0
  const goalPct = Math.min(1, todayXp / state.goal)
  const streak = liveStreak(state)
  const studied = studyStats(state)
  const wotd = UNIQUE_WORDS[Math.abs([...today()].reduce((a, c) => a * 31 + c.charCodeAt(0), 7)) % UNIQUE_WORDS.length]

  return (
    <div className="shell">
      <aside className="sidebar">
        <div className="brand"><span className="seal">灯</span><span>Lantern<small>HSK 3–5</small></span></div>
        <nav aria-label="Main">
          {NAV.map(([id, zh, label]) => (
            <button key={id} className={view === id ? 'active' : ''} onClick={() => setView(id)}>
              <span className="nav-zh">{zh}</span><span className="nav-label">{label}</span>
            </button>
          ))}
        </nav>
        <nav className="side-foot" aria-label="More">
          <button onClick={() => setNoting(true)}><span className="nav-zh">✎</span><span className="nav-label">Leave a note</span></button>
          {hosted() && <button onClick={askSignOut}><span className="nav-zh">出</span><span className="nav-label">Sign out</span></button>}
        </nav>
      </aside>

      <div className="main-col">
      <MobileHeader studied={studied} streak={streak} xp={state.xp} todayXp={todayXp} goal={state.goal} goalPct={goalPct} onLog={() => setLogging({})} />
      <main className="main" key={view}>
        {view === 'home' && (
          <Home state={state} setTrack={t => set({ track: t })} setMode={m => set({ mode: m })}
            isUnlocked={isUnlocked} dueCount={due.length} seenCount={seen.length}
            onStart={startLesson} onStep={startStep} onPractice={startPractice} onTestOut={startTestOut}
            onPlacement={() => setView('placement')} onPlace={setPlacing} />
        )}
        {view === 'placement' && <PlacementPage state={state} onStart={setPlacing} />}
        {view === 'watch' && <Watch state={state} onAnswer={(id, ok, meta) => setState(s => recordAnswer(s, id, ok, meta))} onAward={award} onLog={setLogging} onAddReview={addReview} />}
        {view === 'theater' && <Theater state={state} onAnswer={(id, ok, meta) => setState(s => recordAnswer(s, id, ok, meta))} onAddReview={addReview} onDone={(xp, { id, accuracy }) => setState(s => {
          const prev = s.theater?.[id]
          const next = finishSession(s, { kind: 'theater', track: 'everyday' }, xp, accuracy)
          return { ...next, theater: { ...s.theater, [id]: { best: Math.max(prev?.best ?? 0, accuracy), times: (prev?.times ?? 0) + 1 } } }
        })} />}
        {view === 'stories' && <StoryList state={state} onOpen={setStory} onAward={award} onAddReview={addReview} />}
        {view === 'chat' && <ChatList state={state} onOpen={setChat} />}
        {view === 'words' && <Words state={state} onGrammar={() => setView('grammar')} onAnswer={(id, ok, meta) => setState(s => recordAnswer(s, id, ok, meta))} onReviewed={flashcardsDone} />}
        {view === 'grammar' && <Grammar state={state} point={point} onPoint={setPoint} onDrill={g => startGrammar(g)} onHomework={setHomework} onAward={award}
          onAnswer={(id, ok, meta) => setState(s => recordAnswer(s, id, ok, meta))} onReviewed={flashcardsDone} />}
        {view === 'characters' && <Characters state={state} inReview={t => inReview(state, t)} onAddReview={addReview} onReviewed={flashcardsDone}
          onMapDone={(c, n, of, all) => {
            setState(s => ({ ...s, maps: { ...s.maps, [c]: { n: Math.max(s.maps?.[c]?.n || 0, n), of, times: (s.maps?.[c]?.times || 0) + 1 } } }))
            award(Math.min(30, 2 * all), { kind: 'wordmap', label: `Word map · ${c}`, n, acc: n / of })
          }}
          onRadicals={(id, ok) => setState(s => ({ ...s, radicals: answerRadical(s.radicals, id, ok) }))}
          onRadicalsDone={(n, of) => award(5 + n, { kind: 'radicals', label: 'Radicals quiz', n: of, acc: n / of })}
          onWrite={(c, ok) => setState(s => ({ ...s, writing: answerWriting(s.writing, c, ok) }))}
          onWriteDone={(n, of) => award(2 * of + 2 * n, { kind: 'writing', label: 'Writing practice', n: of, acc: n / of })} />}
        {view === 'review' && (
          <Review state={state}
            onAnswer={(id, ok, meta) => setState(s => recordAnswer(s, id, ok, meta))}
            onGradeCard={(key, g) => setState(s => gradeCard(s, key, g))}
            onReviewed={flashcardsDone}
            onSaveDeck={d => setState(s => ({ ...s, decks: [...(s.decks || []).filter(x => x.id !== d.id), { ...d, u: Date.now() }] }))}
            onDeleteDeck={id => setState(s => ({
              ...s, decks: (s.decks || []).filter(x => x.id !== id), deletedDecks: [...(s.deletedDecks || []), id],
              cards: Object.fromEntries(Object.entries(s.cards || {}).filter(([k]) => !k.startsWith(id + ':'))),
            }))} />
        )}
        {view === 'insights' && <Insights state={state} onSmart={(words, title) => startSmart(words, title)} />}
        {view === 'progress' && <Progress state={state} onPickTrack={t => { set({ track: t }); setView('home') }} />}
        {view === 'feedback' && <FeedbackPage notes={state.feedback} onNew={() => setNoting(true)} onUpdate={saveNote} />}
        {view === 'settings' && <Settings state={state} setState={setState} sync={sync} onSync={runSync} onReset={() => setState(resetProgress)} />}
      </main>
      </div>

      <aside className="rail">
        <div className="rail-stats three">
          <div className={`rail-stat days ${studied.total ? 'lit' : ''}`} title={`${studied.total} days studied in total · ${studied.thisMonth} this month · ${studied.last30} in the last 30 days`}>
            <span>📅</span><b>{studied.total}</b><small>days studied</small>
          </div>
          <div className={`rail-stat ${streak ? 'lit' : ''}`} title={`Day streak · best ${studied.best}`}><span className="flame">🔥</span><b>{streak}</b><small>day streak</small></div>
          <div className="rail-stat" title="Total XP"><span>✦</span><b>{state.xp}</b><small>total XP</small></div>
        </div>
        <div className="card goal-card">
          <svg viewBox="0 0 44 44" className="ring">
            <circle cx="22" cy="22" r="18" className="ring-bg" />
            <circle cx="22" cy="22" r="18" className="ring-fg" style={{ strokeDasharray: `${goalPct * 113} 113` }} />
          </svg>
          <div>
            <b>Daily goal</b>
            <p className="muted small">{todayXp} / {state.goal} XP{goalPct >= 1 ? ' · done! 🎉' : ''}</p>
          </div>
        </div>
        <button className="btn soft log-btn" onClick={() => setLogging({})} title="Count Chinese you did outside the app">＋ Log study</button>
        <div className="card">
          <b className="card-title">Your tracks</b>
          {TRACKS.map(t => {
            const s = trackStatus(state, t.id)
            return (
              <button key={t.id} className={`rail-track ${t.id === track.id ? 'active' : ''}`} style={{ '--accent': t.color }}
                onClick={() => { set({ track: t.id }); setView('home') }}>
                <span className="track-glyph sm">{t.zh}</span>
                <span className="rt-main"><span>{t.title}</span><span className="tp-bar"><i style={{ width: `${(s.done / s.total) * 100}%` }} /></span></span>
                <small>{s.level ? `HSK ${s.level}` : '✓'}</small>
              </button>
            )
          })}
          <p className="muted small rail-note">Finishing a track’s lessons or testing out moves its bar. Everything else only adds to your total XP.</p>
        </div>
        {wotd && (
          <button className="card wotd" onClick={() => speak(wotd.h)}>
            <span className="eyebrow">Word of the day</span>
            <span className="wotd-zh">{wotd.h}</span>
            <span className="wotd-py">{wotd.p}</span>
            <span className="muted small">{wotd.e}</span>
          </button>
        )}
      </aside>
      <MobileTabBar nav={NAV} view={view} setView={setView} onLog={() => setLogging({})} onNote={() => setNoting(true)} wotd={wotd} />
      {logging && <LogStudy preset={logging} onLog={award} onClose={() => setLogging(null)} />}
      {notes}
    </div>
  )
}
