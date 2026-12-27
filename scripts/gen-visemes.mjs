// Voice + lip-sync data for the 3D Theater episode (The Parcel for 802 · 3D), using the Azure Speech SDK.
//
//   node scripts/gen-visemes.mjs --dry-run   # list lines, voices, styles and character count; no API calls
//   node scripts/gen-visemes.mjs             # synthesize missing lines (incremental, safe to re-run)
//   node scripts/gen-visemes.mjs --force     # re-synthesize every line
//
// Each line is spoken in its cast member's voice (same casting as the 2D episode, src/lib/voices.js) with an
// mstts:express-as style chosen per line in src/components/theater3d/parcelDirection.js.
// Output: public/theater3d/audio/<line>-<hash>.mp3 and public/theater3d/ep-parcel.json:
//   { lines: [{ file, voice, style, dur, visemes: [[seconds, azureVisemeId], …], words: [[seconds, seconds, text], …] }] }
// Keys come from .env.local (AZURE_SPEECH_KEY / AZURE_SPEECH_REGION) and are never printed.
import { existsSync, mkdirSync, readFileSync, writeFileSync, readdirSync, unlinkSync } from 'node:fs'
import { createHash } from 'node:crypto'
import { resolve, join } from 'node:path'
import { pathToFileURL } from 'node:url'
import { AZURE_VOICES } from '../src/lib/voices.js'

if (existsSync('.env.local')) process.loadEnvFile('.env.local')
const args = process.argv.slice(2)
const DRY = args.includes('--dry-run')
const FORCE = args.includes('--force')
const OUT = resolve('public/theater3d/audio')
const JSON_OUT = resolve('public/theater3d/ep-parcel.json')

const load = async p => import(pathToFileURL(resolve(p)).href)
const ep = (await load('src/data/episodes/parcel.js')).default
const { LINES, ROLE_OF } = await load('src/components/theater3d/parcelDirection.js')
const beats = ep.scenes.flatMap(sc => sc.beats)
if (beats.length !== LINES.length) { console.error(`Direction has ${LINES.length} lines but the episode has ${beats.length}`); process.exit(1) }

const esc = s => s.replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;')
const ssmlFor = (text, voice, style, degree) => {
  const body = `<prosody rate="-8%">${esc(text)}</prosody>`
  const inner = style ? `<mstts:express-as style="${style}" styledegree="${degree ?? 1}">${body}</mstts:express-as>` : body
  return `<speak version="1.0" xmlns="http://www.w3.org/2001/10/synthesis" xmlns:mstts="https://www.w3.org/2001/mstts" xml:lang="zh-CN"><voice name="${voice}">${inner}</voice></speak>`
}
const jobs = beats.map((b, k) => {
  const voice = AZURE_VOICES[ROLE_OF[b.s]] || AZURE_VOICES.default
  const { style, degree } = LINES[k]
  const ssml = ssmlFor(b.zh, voice, style, degree)
  const file = `${String(k).padStart(2, '0')}-${createHash('sha1').update(ssml).digest('hex').slice(0, 10)}.mp3`
  return { k, text: b.zh, voice, style, degree, ssml, file }
})

const prev = existsSync(JSON_OUT) ? JSON.parse(readFileSync(JSON_OUT, 'utf8')) : { lines: [] }
const todo = jobs.filter(j => FORCE || !existsSync(join(OUT, j.file)) || prev.lines?.[j.k]?.file !== j.file)
const chars = todo.reduce((a, j) => a + [...j.text].length, 0)
for (const j of jobs) console.log(`${String(j.k).padStart(2)} ${j.voice.replace('zh-CN-', '').padEnd(13)} ${(j.style || '-').padEnd(13)} ${todo.includes(j) ? '•' : ' '} ${j.text}`)
console.log(`${jobs.length} lines, ${todo.length} to synthesize (${chars} characters)`)
if (DRY || !todo.length) process.exit(0)
if (!process.env.AZURE_SPEECH_KEY || !process.env.AZURE_SPEECH_REGION) { console.error('Set AZURE_SPEECH_KEY and AZURE_SPEECH_REGION in .env.local'); process.exit(1) }

const sdk = (await import('microsoft-cognitiveservices-speech-sdk')).default
const cfg = sdk.SpeechConfig.fromSubscription(process.env.AZURE_SPEECH_KEY, process.env.AZURE_SPEECH_REGION)
cfg.speechSynthesisOutputFormat = sdk.SpeechSynthesisOutputFormat.Audio24Khz48KBitRateMonoMp3
const TICK = 1e7 // SDK offsets are in 100 ns ticks
const r3 = x => Math.round(x * 1000) / 1000

function synth(j) {
  return new Promise((done, fail) => {
    const s = new sdk.SpeechSynthesizer(cfg, null) // null audio config: keep the bytes, don't play them
    const visemes = [], words = []
    s.visemeReceived = (_, e) => visemes.push([r3(e.audioOffset / TICK), e.visemeId])
    s.wordBoundary = (_, e) => { if (e.boundaryType !== 'PunctuationBoundary') words.push([r3(e.audioOffset / TICK), r3(e.duration / TICK), e.text]) }
    s.speakSsmlAsync(j.ssml, res => {
      s.close()
      if (res.reason !== sdk.ResultReason.SynthesizingAudioCompleted) return fail(new Error(res.errorDetails || `reason ${res.reason}`))
      done({ audio: Buffer.from(res.audioData), dur: r3(res.audioDuration / TICK), visemes, words })
    }, err => { s.close(); fail(new Error(String(err))) })
  })
}

mkdirSync(OUT, { recursive: true })
const lines = jobs.map(j => (prev.lines?.[j.k]?.file === j.file ? prev.lines[j.k] : null))
const sleep = ms => new Promise(r => setTimeout(r, ms))
let failed = 0
for (const j of todo) {
  for (let attempt = 0; attempt < 4; attempt++) {
    try {
      const r = await synth(j)
      writeFileSync(join(OUT, j.file), r.audio)
      lines[j.k] = { file: j.file, voice: j.voice, style: j.style || null, dur: r.dur, visemes: r.visemes, words: r.words }
      console.log(`  ✓ ${j.k} ${r.dur.toFixed(2)}s, ${r.visemes.length} visemes`)
      break
    } catch (e) {
      if (attempt === 3) { failed++; console.error(`  ✗ ${j.k}: ${e.message.slice(0, 200)}`) }
      else await sleep(4000 * 2 ** attempt)
    }
  }
  await sleep(3200) // Azure F0 allows ~20 requests a minute
}
writeFileSync(JSON_OUT, JSON.stringify({ episode: ep.id, lines }))
// Remove clips no longer referenced.
const keep = new Set(lines.filter(Boolean).map(l => l.file))
for (const f of readdirSync(OUT)) if (f.endsWith('.mp3') && !keep.has(f)) unlinkSync(join(OUT, f))
console.log(`Done: ${todo.length - failed} synthesized, ${failed} failed.`)
