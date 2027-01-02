// Prepares an episode of the animated series for the in-app player (Theater, src/data/series.js):
//   node scripts/series.mjs 3            subtitles and cover   → public/theater-video/series-ep03.{subs.json,jpg} (in git)
//   node scripts/series.mjs 3 --video    the video as well     → public/series/ep03.mp4 (not in git: too large)
// It needs the series' own folder, which has a caption-free master and the timed lines of every episode:
//   SERIES_DIR=/path/to/lantern-series (default: next to this project). ffmpeg does the encoding.
import { spawnSync } from 'node:child_process'
import { existsSync, mkdirSync, readFileSync, renameSync, statSync, writeFileSync } from 'node:fs'
import { dirname, join } from 'node:path'
import { fileURLToPath } from 'node:url'

const ROOT = join(dirname(fileURLToPath(import.meta.url)), '..')
const DIR = process.env.SERIES_DIR || join(ROOT, '../lantern-series')
// skip: lines dictation does not ask for. Either nobody says them (texts, signs, phone screens), or a card or sign in the picture
//       shows half of the line or more while it is spoken. Everything else on screen is only a word or two.
// cover: the line whose picture is the cover.
// late: the caption-free master runs this many seconds behind the captioned one, from the given time on (measured on the sound).
const EPISODES = {
  1: { file: 'ep01/ep01-full-music', cover: 3, skip: [46, 52, 82, 115, 131, 139, 140] },
  2: { file: 'ep02/ep02-part1', cover: 8, skip: [9, 17, 21, 30, 38, 54, 55], late: [[81.7, 0.077], [183.1, 0.102]] },
  3: { file: 'ep03/ep03-full', cover: 8, skip: [24, 26, 32, 33, 45, 52, 55, 58, 72], late: [[65.7, 0.005], [137.8, 0.012]] },
  4: { file: 'ep04/ep04-full', cover: 2, skip: [4, 7, 12, 16, 17, 18, 19, 20, 21, 23, 25, 27, 28, 41, 49, 50, 51, 55, 56, 57, 58, 59, 61, 69, 82, 83, 104, 106, 108, 113, 114, 124, 131] },
  5: { file: 'ep05/ep05-full', cover: 41, skip: [6, 14, 24, 25, 30, 35, 39, 47, 59, 61, 69, 71, 84, 87, 91, 92, 93] },
  6: { file: 'ep06/ep06-full', cover: 23, skip: [2, 33, 36, 45, 62, 66, 68, 70, 80, 85, 101, 111, 117, 118, 126, 129, 130, 132, 133, 135, 149, 151, 160, 162, 167, 168, 169, 172] },
  7: { file: 'ep07/ep07-full', cover: 20, skip: [5, 7, 16, 25, 41, 67, 106, 118, 124, 125, 126, 128, 136, 137, 138], late: [[54.6, 0.008]] },
  8: { file: 'ep08/ep08-full', cover: 156, skip: [18, 24, 35, 36, 37, 43, 45, 55, 63, 69, 70, 76, 79, 92, 100, 101, 102, 127, 128, 129, 132, 137, 142, 144, 149, 151, 154, 158, 159, 160, 169] },
  9: { file: 'ep09/ep09-full', cover: 102, skip: [13, 26, 27, 31, 32, 37, 55, 76, 78, 95, 102, 103, 104, 109, 126] },
}

const n = +process.argv[2], ep = EPISODES[n]
if (!ep) { console.error(`Which episode? node scripts/series.mjs <${Object.keys(EPISODES).join('|')}> [--video]`); process.exit(1) }
const master = join(DIR, `${ep.file}.clean.mp4`), id = `ep0${n}`
if (!existsSync(master)) { console.error(`No master at ${master}. Set SERIES_DIR to the series' folder.`); process.exit(1) }
const ffmpeg = (...args) => { const r = spawnSync('nice', ['ffmpeg', '-v', 'error', '-y', ...args], { stdio: 'inherit' }); if (r.status !== 0) process.exit(1) }

const src = JSON.parse(readFileSync(join(DIR, `${ep.file}.subs.json`), 'utf8'))
const shift = t => Math.round((t + ((ep.late || []).filter(([from]) => t >= from).pop()?.[1] || 0)) * 1000) / 1000
const cues = src.cues.map((c, i) => ({
  i, s: c.s, zh: c.zh, py: c.py, en: c.en, tokens: c.tokens.map(({ t, p, e }) => ({ t, p, e })), start: shift(c.start), end: shift(c.end),
  ...(c.en_audio && { en_audio: true }), ...(ep.skip.includes(i) && { ask: false }),
}))
const out = join(ROOT, 'public/theater-video')
writeFileSync(join(out, `series-${id}.subs.json`), `{"id":"series-${id}","cues":[\n${cues.map(c => JSON.stringify(c)).join(',\n')}\n]}\n`)
const at = cues[ep.cover]
ffmpeg('-ss', String(at.start + (at.end - at.start) * 0.7), '-i', master, '-frames:v', '1', '-vf', 'scale=640:-2', '-q:v', '4', join(out, `series-${id}.jpg`))
console.log(`${id}: ${cues.length} lines`)

if (process.argv.includes('--video')) {
  const dir = join(ROOT, 'public/series'), to = join(dir, `${id}.mp4`), tmp = join(dir, `.${id}.part.mp4`)
  mkdirSync(dir, { recursive: true })
  // A keyframe every 2 seconds, so going back to replay a line is quick.
  ffmpeg('-i', master, '-vf', 'scale=-2:720', '-c:v', 'libx264', '-preset', 'slow', '-crf', process.env.CRF || '28', '-tune', 'animation', '-g', '48', '-pix_fmt', 'yuv420p',
    '-c:a', 'aac', '-b:a', '96k', '-ac', '2', '-movflags', '+faststart', '-map_metadata', '-1', tmp)
  renameSync(tmp, to)
  console.log(`${to}: ${(statSync(to).size / 1e6).toFixed(1)} MB`)
}
