// Send the creator dashboard's numbers to the private page at /studio.
//   node --env-file=.env.local scripts/studio-push.mjs /path/to/data.json [--dry-run]
// Needs STUDIO_KEY (the same value on the server). Only what api/_studio.js lists leaves this computer.
import { readFileSync } from 'node:fs'
import { slim } from '../api/_studio.js'

const file = process.argv.slice(2).find(a => !a.startsWith('--')), dry = process.argv.includes('--dry-run')
const stop = m => { console.error(`✗ ${m}`); process.exit(1) }
if (!file) stop('Which file? scripts/studio-push.mjs /path/to/data.json')
const full = readFileSync(file, 'utf8'), body = JSON.stringify(slim(JSON.parse(full)) ?? stop('That is not a dashboard file.'))
if (dry) { console.log(body); process.exit() }
if (!process.env.STUDIO_KEY) stop('STUDIO_KEY is not set.')
const site = (process.env.SITE_URL || 'https://lanternhsk.com').replace(/\/$/, '')
const r = await fetch(site + '/api/studio', { method: 'POST', redirect: 'error', headers: { authorization: `Bearer ${process.env.STUDIO_KEY}`, 'content-type': 'application/json' }, body, signal: AbortSignal.timeout(20000) })
if (!r.ok) stop(`The site answered ${r.status}.`)
console.log(`✓ Sent ${Math.round(body.length / 1024)} KB of ${Math.round(full.length / 1024)} KB`)
