// Audio playback. Priority:
//  1. Studio audio: pre-generated neural TTS clips in /audio (see scripts/gen-audio.mjs), looked up via manifest.json.
//  2. The best browser voice available (Google 普通话 > Tingting > other zh-CN), never the macOS novelty voices.

const has = typeof window !== 'undefined' && 'speechSynthesis' in window
let baseRate = 1
let preferredVoiceName = null
let voice = null
let manifest = null // { voices: { key: voiceName }, clips: { "<voiceKey>|<text>": "file.mp3" } }
let current = null  // currently playing <audio>

export const setRate = r => { baseRate = r }
export const setPreferredVoice = name => { preferredVoiceName = name || null; pickVoice() }

// ---------- studio audio ----------
export const manifestReady = fetch('/audio/manifest.json')
  .then(r => (r.ok ? r.json() : null))
  .then(m => { manifest = m })
  .catch(() => {})

export const studioClipCount = () => (manifest ? Object.keys(manifest.clips).length : 0)

const norm = t => t.trim()
function clipFor(text, voiceKey) {
  if (!manifest) return null
  const t = norm(text)
  return manifest.clips[`${voiceKey || 'default'}|${t}`] || manifest.clips[`default|${t}`] || null
}

// ---------- browser voices ----------
const NOVELTY = /^(Eddy|Flo|Grandma|Grandpa|Reed|Rocko|Sandy|Shelley|Bad News|Bells|Boing|Bubbles|Cellos|Wobble|Zarvox|Trinoids|Whisper|Albert|Fred|Junior|Ralph|Kathy|Superstar|Jester|Organ)\b/i
function rank(v) {
  if (NOVELTY.test(v.name)) return -1
  let s = 0
  if (/zh[-_]CN/i.test(v.lang)) s += 50
  else if (/^zh/i.test(v.lang)) s += 10
  if (/Google/i.test(v.name)) s += 30
  if (/(Premium|Enhanced|Neural|Natural)/i.test(v.name)) s += 25
  if (/(Tingting|Lili|Yaoyao|Xiaoxiao|Yunxi|Huihui|Kangkang)/i.test(v.name)) s += 15
  return s
}
export function chineseVoices() {
  if (!has) return []
  return speechSynthesis.getVoices().filter(v => /^(zh|cmn)/i.test(v.lang) && !/HK|yue/i.test(v.lang) && rank(v) >= 0).sort((a, b) => rank(b) - rank(a))
}
function pickVoice() {
  const vs = chineseVoices()
  voice = vs.find(v => v.name === preferredVoiceName) || vs[0] || null
}
if (has) {
  pickVoice()
  speechSynthesis.onvoiceschanged = pickVoice
}

// voiceKey: optional studio voice role (e.g. a story speaker's voice); rate: 1 = normal, <1 slower.
export function speak(text, rate = 0.9, voiceKey = null) {
  if (!text) return
  stop()
  const file = clipFor(text, voiceKey)
  if (file) {
    const a = new Audio(`/audio/${file}`)
    a.preservesPitch = true
    a.playbackRate = Math.max(0.5, Math.min(2, (rate / 0.9) * baseRate))
    current = a
    a.play().catch(() => browserSpeak(text, rate))
    return
  }
  browserSpeak(text, rate)
}

function browserSpeak(text, rate) {
  if (!has) return
  const u = new SpeechSynthesisUtterance(text)
  u.lang = 'zh-CN'
  if (voice) u.voice = voice
  u.rate = rate * baseRate
  speechSynthesis.speak(u)
}

export function stop() {
  settlePending(false)
  if (current) { current.pause(); current = null }
  if (has) speechSynthesis.cancel()
}

// ---------- promise-based playback (Theater) ----------
// speakAsync resolves true when the line finishes, or false if it was interrupted by stop()/speak()/another speakAsync.
// A length-based guard timer resolves it anyway if the browser never fires an end event.
let pending = null
function settlePending(ok) { const p = pending; pending = null; if (p) p(ok) }

export function speakAsync(text, rate = 0.9, voiceKey = null) {
  stop()
  if (!text) return Promise.resolve(true)
  return new Promise(resolve => {
    let settled = false, timer = null
    const done = ok => {
      if (settled) return
      settled = true; clearTimeout(timer)
      if (pending === done) pending = null
      resolve(ok)
    }
    pending = done
    const eff = Math.max(0.3, rate * baseRate)
    const est = ([...text.trim()].length * 300) / eff + 1500 // generous reading-time estimate (ms)
    const guard = ms => { clearTimeout(timer); timer = setTimeout(() => done(true), ms) }
    const viaBrowser = () => {
      if (settled) return
      if (!has) return guard(est * 0.7)
      const u = new SpeechSynthesisUtterance(text)
      u.lang = 'zh-CN'
      if (voice) u.voice = voice
      u.rate = rate * baseRate
      u.onend = () => done(true)
      u.onerror = e => done(!(e.error === 'interrupted' || e.error === 'canceled'))
      speechSynthesis.speak(u)
      guard(est + 3000)
    }
    const file = clipFor(text, voiceKey)
    if (!file) return viaBrowser()
    const a = new Audio(`/audio/${file}`)
    a.preservesPitch = true
    a.playbackRate = Math.max(0.5, Math.min(2, (rate / 0.9) * baseRate))
    current = a
    const fallback = () => { if (current === a && !settled) { current = null; viaBrowser() } }
    a.onended = () => { if (current === a) current = null; done(true) }
    a.onerror = fallback
    a.play().then(() => { if (a.duration) guard((a.duration * 1000) / a.playbackRate + 2500) }).catch(fallback)
    guard(est + 6000)
  })
}
