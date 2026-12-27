// Convert a Chinese WebVTT caption file into a smart-subtitle file for the Cinema player: public/subs/<youtubeId>.json
//
//   node scripts/vtt-to-subs.mjs <file.vtt> <youtubeId>          # writes public/subs/<youtubeId>.json
//   node scripts/vtt-to-subs.mjs <file.vtt> <youtubeId> --dry    # print the cues instead
//
// Typical source (fetch captions as text only, into a scratch folder outside public/):
//   yt-dlp --skip-download --write-subs --write-auto-subs --sub-langs 'zh.*' --sub-format vtt -o '<scratch>/%(id)s' <url>
//
// Output: { id, kind: 'youtube', cues: [{ start, end, zh, en, tokens: [{ t, p?, e?, hsk? }] }] } (seconds).
// English: re-running keeps any `en` already written for the same line, so translations can be filled in by hand
// (or by Claude) in the JSON and survive a re-import. Lines still missing English are listed at the end.
// Glosses come from the course word list + scripts/subs/glossary.mjs; unglossed tokens are listed so they can be added.
// Captions in traditional characters need converting to simplified first (the word list is simplified).
import { existsSync, readFileSync, writeFileSync, mkdirSync } from 'node:fs'
import * as OpenCC from 'opencc-js'
import { courseDict, makeTokenizer, writeIndex } from './subs/tokenize.mjs'

const [file, id] = process.argv.slice(2).filter(a => !a.startsWith('--'))
const DRY = process.argv.includes('--dry')
if (!file || !id) { console.error('usage: node scripts/vtt-to-subs.mjs <file.vtt> <youtubeId> [--dry]'); process.exit(1) }

const ts = s => { const p = s.trim().split(':').map(Number); return p.length === 3 ? p[0] * 3600 + p[1] * 60 + p[2] : p[0] * 60 + p[1] }
// Decode entities first (some captions carry escaped tags like &lt;b&gt;), then strip tags; traditional -> simplified.
const toCn = OpenCC.Converter({ from: 'tw', to: 'cn' })
const clean = s => toCn(s.replace(/&nbsp;/g, ' ').replace(/&lt;/g, '<').replace(/&gt;/g, '>').replace(/&amp;/g, '&')
  .replace(/<[^>]+>/g, '').replace(/♫|♪/g, '').replace(/\s+/g, ' ').trim())

// Parse cues. YouTube auto-captions repeat the previous line as a "rolling" first row; keep only new text.
export function parseVtt(text) {
  const blocks = text.replace(/\r/g, '').split(/\n\n+/)
  const raw = []
  for (const b of blocks) {
    const lines = b.split('\n')
    const k = lines.findIndex(l => l.includes('-->'))
    if (k < 0) continue
    const [a, z] = lines[k].split('-->')
    const body = lines.slice(k + 1).map(clean).filter(Boolean)
    if (!body.length) continue
    raw.push({ start: ts(a), end: ts(z.trim().split(/\s+/)[0]), lines: body })
  }
  const cues = []
  for (const c of raw) {
    const prev = cues[cues.length - 1]
    const lines = prev ? c.lines.filter(l => l !== prev.zh) : c.lines
    const zh = lines.join(' ').trim()
    if (!zh) { if (prev) prev.end = Math.max(prev.end, c.end); continue }
    if (prev && prev.zh === zh) { prev.end = Math.max(prev.end, c.end); continue }
    if (c.end - c.start < 0.05 && prev) continue // 10 ms "transition" cues in auto-captions
    cues.push({ start: +c.start.toFixed(2), end: +c.end.toFixed(2), zh })
  }
  // Cues must not overlap for the "current line" to be unambiguous.
  for (let i = 0; i < cues.length - 1; i++) if (cues[i].end > cues[i + 1].start) cues[i].end = cues[i + 1].start
  return cues
}

const out = `public/subs/${id}.json`
const prior = existsSync(out) ? JSON.parse(readFileSync(out, 'utf8')) : null
// Keep English already written: matched by start time + text (repeated lines like 对 / 然后呢 mean different things in
// different places), falling back to the text alone if timings shifted.
const enAt = Object.fromEntries((prior?.cues || []).filter(c => c.en).map(c => [`${c.start}|${c.zh}`, c.en]))
const enFor = Object.fromEntries((prior?.cues || []).filter(c => c.en).map(c => [c.zh, c.en]))
// Per-clip vocabulary (multi-character words and glosses for this video): scripts/subs/vocab/<id>.json { word: { p, e } }
const vocabFile = `scripts/subs/vocab/${id}.json`
const vocab = existsSync(vocabFile) ? JSON.parse(readFileSync(vocabFile, 'utf8')) : {}
const { tokenize, unknown } = makeTokenizer(await courseDict(), vocab)
const cues = parseVtt(readFileSync(file, 'utf8')).map(c => ({ ...c, en: enAt[`${c.start}|${c.zh}`] || enFor[c.zh] || '', tokens: tokenize(c.zh) }))

if (DRY) for (const c of cues) console.log(`${c.start.toFixed(1)}–${c.end.toFixed(1)}  ${c.zh}${c.en ? '  | ' + c.en : ''}`)
else {
  mkdirSync('public/subs', { recursive: true })
  writeFileSync(out, JSON.stringify({ id, kind: 'youtube', cues }))
  console.log(`${out}: ${cues.length} cues`)
  writeIndex()
}
const missing = cues.filter(c => !c.en).length
if (missing) console.log(`${missing} lines have no English yet (fill "en" in ${out} and re-run to keep it).`)
if (unknown.size) console.log(`Unglossed (${unknown.size}): ${[...unknown.keys()].join(' ')}`)
