// Import every caption file in a folder fetched with yt-dlp (<id>.<lang>.vtt), picking the best Chinese track per clip,
// then run vtt-to-subs on each.   node scripts/import-captions.mjs <captionsDir>
// Preference: simplified (zh-Hans, zh-CN) > plain zh > traditional (converted). Tracks auto-translated from another
// language (zh-Hans-en etc.) are skipped: they are machine translations, not what's being said.
import { readdirSync, readFileSync } from 'node:fs'
import { execFileSync } from 'node:child_process'
import { join } from 'node:path'

const dir = process.argv[2]
if (!dir) { console.error('usage: node scripts/import-captions.mjs <captionsDir>'); process.exit(1) }
const RANK = ['zh-Hans', 'zh-CN', 'zh', 'zh-Hant', 'zh-TW', 'zh-HK']
const best = {}
for (const f of readdirSync(dir).filter(f => f.endsWith('.vtt'))) {
  const m = f.match(/^(.+?)\.(zh(?:-[A-Za-z]+)?)\.vtt$/)
  if (!m) continue // e.g. zh-Hans-en: translated from English
  const [, id, lang] = m
  const r = RANK.indexOf(lang)
  if (r < 0) continue
  if (!/[\u4e00-\u9fff]/.test(readFileSync(join(dir, f), 'utf8'))) continue // empty track
  // Some zh-Hans tracks carry pinyin lines (tone marks); prefer another track for those.
  if (r === 0 && /^[a-z ]*[āáǎàēéěèīíǐìōóǒòūúǔùǖǘǚǜ][a-zāáǎàēéěèīíǐìōóǒòūúǔùǖǘǚǜ ]{8,}$/m.test(readFileSync(join(dir, f), 'utf8'))) continue
  if (!best[id] || r < best[id].r) best[id] = { r, f }
}
for (const [id, { f }] of Object.entries(best)) {
  const out = execFileSync('node', ['scripts/vtt-to-subs.mjs', join(dir, f), id], { encoding: 'utf8' })
  console.log(`${id} <- ${f}: ${out.split('\n')[0].replace(/^.*: /, '')}`)
}
