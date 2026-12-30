// Refresh public/studio from the creator dashboard's own page, so the local and hosted versions look the same.
//   node scripts/studio-ui.mjs /path/to/creator-dashboard
import { mkdirSync, readFileSync, writeFileSync, copyFileSync } from 'node:fs'
const from = process.argv[2] ? `${process.argv[2].replace(/\/$/, '')}/web` : null
if (!from) { console.error('Usage: node scripts/studio-ui.mjs /path/to/creator-dashboard'); process.exit(1) }
let html = readFileSync(`${from}/index.html`, 'utf8')
const swap = (a, b) => { if (!html.match(a)) throw new Error(`The page changed: ${a} not found`); html = html.replace(a, b) }
swap(/\/web\//g, '/studio/')
swap('<body class="viz-root">', '<body class="viz-root" data-src="/api/studio">')
swap('<title>Creator dashboard</title>', '<title>Studio</title>\n<meta name="robots" content="noindex">\n<link rel="icon" href="/icons/icon-192.png">')
// Covers, notes and record keeping need files that stay on the computer.
swap(/\s*<a href="#videos">Videos<\/a>/, '')
swap(/<a href="#research">Research<\/a>/, '')
swap(/<a href="#setup">Setup<\/a>/, '')
swap(/<button id="refresh"[^]*?<\/button>/, '')
swap(/  <div class="page" id="page-videos"[^]*?\n  <\/div>\n/, '')
swap(/  <div class="page" id="page-research"[^]*?\n  <\/div>\n/, '')
swap(/  <div class="page" id="page-setup"[^]*?\n  <\/div>\n/, '')
swap(/    <details class="card"><summary>Ideas and drafts[^\n]*\n    <details class="card"><summary>Posting log[^\n]*\n/, '')
mkdirSync('public/studio', { recursive: true })
writeFileSync('public/studio/index.html', html)
copyFileSync(`${from}/style.css`, 'public/studio/style.css')
// Names of drafts are only used by the Videos page, and this folder is public.
const js = readFileSync(`${from}/app.js`, 'utf8'), names = /const TECH = \[[^\]]*\], TECH_VIDEOS = \[[^\]]*\];/
if (!names.test(js)) throw new Error('The page changed: the list of technical videos was not found')
writeFileSync('public/studio/app.js', js.replace(names, 'const TECH = [], TECH_VIDEOS = [];'))
console.log('✓ public/studio')
