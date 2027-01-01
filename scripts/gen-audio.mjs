// Generate studio-quality audio for everything the app speaks, using a neural TTS service.
//
//   node scripts/gen-audio.mjs --dry-run      # count clips/characters and estimate cost, no API calls
//   node scripts/gen-audio.mjs                # generate missing clips (incremental, safe to re-run)
//   node scripts/gen-audio.mjs --limit 20     # generate only 20 clips (try it out first)
//
// Keys go in .env.local (never committed), e.g.
//   TTS_PROVIDER=azure
//   AZURE_SPEECH_KEY=...
//   AZURE_SPEECH_REGION=eastus
// or
//   TTS_PROVIDER=elevenlabs
//   ELEVENLABS_API_KEY=...
//   ELEVENLABS_VOICE_F=<voice id>   ELEVENLABS_VOICE_M=<voice id>
//
// Output: public/audio/*.mp3 + public/audio/manifest.json ("<role>|<text>" -> file).
import { existsSync, mkdirSync, readFileSync, writeFileSync, readdirSync } from 'node:fs'
import { createHash } from 'node:crypto'
import { resolve, join } from 'node:path'
import { pathToFileURL } from 'node:url'
import { storyVoiceRoles, AZURE_VOICES, ROTATION } from '../src/lib/voices.js'

if (existsSync('.env.local')) process.loadEnvFile('.env.local')
const args = process.argv.slice(2)
const DRY = args.includes('--dry-run')
const LIMIT = args.includes('--limit') ? +args[args.indexOf('--limit') + 1] : Infinity
// Free tiers are rate-limited (Azure F0: ~20 requests/minute). --per-minute N paces requests.
const PER_MIN = args.includes('--per-minute') ? +args[args.indexOf('--per-minute') + 1] : null
const PROVIDER = (process.env.TTS_PROVIDER || 'azure').toLowerCase()
const OUT = resolve('public/audio')
const MANIFEST = join(OUT, 'manifest.json')

// ---------- collect every (role, text) the app can play ----------
const load = async p => (await import(pathToFileURL(resolve(p)).href)).default
const trackFiles = readdirSync('src/data/tracks').filter(f => f.endsWith('.js'))
const placementFiles = existsSync('src/data/placement') ? readdirSync('src/data/placement').filter(f => f.endsWith('.js') && f !== 'index.js') : []
const want = new Map() // key -> { role, text }
const add = (role, text) => { const t = text?.trim(); if (t) want.set(`${role}|${t}`, { role, text: t }) }

// Placement first: it is what gets used before any lessons.
for (const f of placementFiles) {
  const b = await load(`src/data/placement/${f}`)
  b.items.forEach(it => { if (it.type === 'listen') add('default', it.audio); if (it.type === 'meaning') add('default', it.zh) })
}
// Theater episodes next: each line in its cast member's voice role; vocab glosses on the default voice.
const episodeFiles = existsSync('src/data/episodes') ? readdirSync('src/data/episodes').filter(f => f.endsWith('.js') && f !== 'index.js') : []
const episodeKeys = new Set()
for (const f of episodeFiles) {
  const ep = await load(`src/data/episodes/${f}`)
  const roles = Object.fromEntries(ep.cast.map(c => [c.id, c.role]))
  const addEp = (role, text) => { add(role, text); const t = text?.trim(); if (t) episodeKeys.add(`${role}|${t}`) }
  ep.scenes.forEach(sc => sc.beats.forEach(b => addEp(roles[b.s] || 'default', b.zh)))
  ep.vocab?.forEach(([h]) => addEp('default', h))
}
for (const f of trackFiles) {
  const t = await load(`src/data/tracks/${f}`)
  for (const u of t.units) {
    u.words.forEach(([h]) => add('default', h))
    u.sentences.forEach(([toks]) => { add('default', toks.join('')); toks.forEach(tok => add('default', tok)) })
    u.tip?.examples?.forEach(([zh]) => add('default', zh))
  }
  for (const s of t.stories || []) {
    const roles = storyVoiceRoles(s)
    s.items.forEach(it => it.zh && add(roles[it.s] || 'default', it.zh))
  }
}
// Books: every chapter line in its character's voice, and the chapter's new words.
for (const f of readdirSync('src/data/books').filter(f => !/^index|-videos/.test(f))) {
  const b = await load(`src/data/books/${f}`)
  for (const c of b.chapters) {
    const roles = storyVoiceRoles({ ...c, voices: b.voices })
    c.items.forEach(it => it.zh && add(roles[it.s] || 'default', it.zh))
    c.words?.forEach(([h]) => add('default', h))
  }
}

// ---------- providers ----------
const esc = s => s.replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;')
const PROVIDERS = {
  azure: {
    voice: (role, text) => {
      // Sentences (5+ chars) on the default role rotate through all voices; single words keep the main voice.
      if (role === 'default' && [...text].length >= 5) {
        const h = [...createHash('md5').update(text).digest()].reduce((a, b) => a + b, 0)
        return ROTATION[h % ROTATION.length]
      }
      return AZURE_VOICES[role] || AZURE_VOICES.default
    },
    check() { if (!process.env.AZURE_SPEECH_KEY || !process.env.AZURE_SPEECH_REGION) return 'Set AZURE_SPEECH_KEY and AZURE_SPEECH_REGION in .env.local' },
    async synth(text, voice) {
      const ssml = `<speak version="1.0" xml:lang="zh-CN"><voice name="${voice}"><prosody rate="-8%">${esc(text)}</prosody></voice></speak>`
      return fetch(`https://${process.env.AZURE_SPEECH_REGION}.tts.speech.microsoft.com/cognitiveservices/v1`, {
        method: 'POST',
        headers: {
          'Ocp-Apim-Subscription-Key': process.env.AZURE_SPEECH_KEY,
          'Content-Type': 'application/ssml+xml',
          'X-Microsoft-OutputFormat': 'audio-24khz-48kbitrate-mono-mp3',
          'User-Agent': 'lantern-audio',
        },
        body: ssml,
      })
    },
  },
  elevenlabs: {
    voice: role => (role.startsWith('m') || role === 'announcer'
      ? process.env.ELEVENLABS_VOICE_M || process.env.ELEVENLABS_VOICE_F
      : process.env.ELEVENLABS_VOICE_F || process.env.ELEVENLABS_VOICE_M),
    check() { if (!process.env.ELEVENLABS_API_KEY || !(process.env.ELEVENLABS_VOICE_F || process.env.ELEVENLABS_VOICE_M)) return 'Set ELEVENLABS_API_KEY and ELEVENLABS_VOICE_F / ELEVENLABS_VOICE_M in .env.local' },
    async synth(text, voice) {
      return fetch(`https://api.elevenlabs.io/v1/text-to-speech/${voice}?output_format=mp3_44100_64`, {
        method: 'POST',
        headers: { 'xi-api-key': process.env.ELEVENLABS_API_KEY, 'Content-Type': 'application/json' },
        body: JSON.stringify({ text, model_id: process.env.ELEVENLABS_MODEL || 'eleven_multilingual_v2' }),
      })
    },
  },
}
const P = PROVIDERS[PROVIDER]
if (!P) { console.error(`Unknown TTS_PROVIDER "${PROVIDER}" (use azure or elevenlabs)`); process.exit(1) }

// ---------- plan ----------
mkdirSync(OUT, { recursive: true })
const manifest = existsSync(MANIFEST) ? JSON.parse(readFileSync(MANIFEST, 'utf8')) : { clips: {} }
const fileFor = (voice, text) => createHash('sha1').update(`${PROVIDER}|${voice}|${text}`).digest('hex').slice(0, 16) + '.mp3'
const jobs = []
for (const [key, { role, text }] of want) {
  const voice = P.voice(role, text) || 'unset'
  const file = fileFor(voice, text)
  if (existsSync(join(OUT, file))) { manifest.clips[key] = file; continue }
  jobs.push({ key, role, text, voice, file })
}
const chars = [...want.values()].reduce((a, x) => a + [...x.text].length, 0)
const todoChars = jobs.reduce((a, x) => a + [...x.text].length, 0)
console.log(`Provider: ${PROVIDER}`)
console.log(`Clips: ${want.size} total, ${want.size - jobs.length} already generated, ${jobs.length} to generate`)
console.log(`Characters: ${chars} total, ${todoChars} to generate`)
if (episodeKeys.size) {
  const epTodo = jobs.filter(j => episodeKeys.has(j.key))
  console.log(`  Theater episodes: ${episodeKeys.size} clips (${[...episodeKeys].reduce((a, k) => a + [...want.get(k).text].length, 0)} chars), ${epTodo.length} to generate (${epTodo.reduce((a, x) => a + [...x.text].length, 0)} chars)`)
}
console.log('Check your provider\'s current pricing; Chinese characters count as 1 character each on both services.')
if (DRY) process.exit(0)
const problem = P.check()
if (problem) { console.error(problem); process.exit(1) }

// ---------- generate ----------
const sleep = ms => new Promise(r => setTimeout(r, ms))
const todo = jobs.slice(0, LIMIT)
let done = 0, failed = 0
async function worker() {
  while (todo.length) {
    const j = todo.shift()
    for (let attempt = 0; attempt < 5; attempt++) {
      try {
        const res = await P.synth(j.text, j.voice)
        if (res.status === 429 || res.status >= 500) { await sleep(Math.max(15000, 1000 * 2 ** attempt)); continue }
        if (!res.ok) throw new Error(`${res.status} ${(await res.text()).slice(0, 200)}`)
        writeFileSync(join(OUT, j.file), Buffer.from(await res.arrayBuffer()))
        manifest.clips[j.key] = j.file
        done++
        if (done % 25 === 0) { writeFileSync(MANIFEST, JSON.stringify(manifest)); console.log(`  ${done} clips…`) }
        if (PER_MIN) await sleep(60000 / PER_MIN)
        break
      } catch (e) {
        if (attempt === 4) { failed++; console.error(`  ✗ ${j.text}: ${e.message}`) }
        else await sleep(1000 * 2 ** attempt)
      }
    }
  }
}
await Promise.all(Array.from({ length: PER_MIN ? 1 : 4 }, worker))
// Drop manifest entries whose file is gone or whose text no longer exists in the content.
for (const k of Object.keys(manifest.clips)) if (!want.has(k) || !existsSync(join(OUT, manifest.clips[k]))) delete manifest.clips[k]
writeFileSync(MANIFEST, JSON.stringify(manifest))
console.log(`Done: ${done} generated, ${failed} failed. Manifest has ${Object.keys(manifest.clips).length} clips.`)
