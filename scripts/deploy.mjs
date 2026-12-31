// Put the current commit live: npm run deploy
// It runs from this machine, not from GitHub, because some files the live site needs are not in the public repo
// (public/dict, public/subs, public/watch, public/series, public/game/assets and two 3D models: see the README). It refuses to deploy unless the commit is pushed and its
// checks passed on GitHub, then makes sure the live site answers properly.
//   SITE_URL       the live address                   default https://lanternhsk.com
//   VERCEL_ARGS    extra arguments for the Vercel CLI  e.g. --scope my-team
import { spawnSync } from 'node:child_process'
import { existsSync, readdirSync } from 'node:fs'
import { homedir } from 'node:os'

const SITE = (process.env.SITE_URL || 'https://lanternhsk.com').replace(/\/$/, '')
const stop = m => { console.error(`\n✗ ${m}`); process.exit(1) }
const read = (cmd, ...args) => {
  const r = spawnSync(cmd, args, { encoding: 'utf8' })
  if (r.status !== 0) stop(`${cmd} ${args.join(' ')} failed: ${(r.stderr || r.error?.message || '').trim()}`)
  return r.stdout.trim()
}
const show = (cmd, ...args) => spawnSync(cmd, args, { stdio: 'inherit' }).status === 0
const wait = ms => new Promise(r => setTimeout(r, ms))

// 1. Only a clean, pushed main goes live.
if (read('git', 'branch', '--show-current') !== 'main') stop('Switch to main first.')
if (read('git', 'status', '--porcelain')) stop('Commit your changes first, so what is live is always in git.')
read('git', 'fetch', '-q', 'origin', 'main')
const sha = read('git', 'rev-parse', 'HEAD')
if (sha !== read('git', 'rev-parse', 'origin/main')) stop('main and origin/main differ. Push (or pull) first.')

// 2. The files that are not in git have to be here, or the live site would lose them.
for (const dir of ['public/dict', 'public/subs', 'public/watch', 'public/series', 'public/game/assets/art', 'public/game/assets/voice']) if (!existsSync(dir) || !readdirSync(dir).length) stop(`${dir} is missing or empty, and the live site needs it.`)
for (const f of ['AvatarSample_C', 'VRM1_Constraint_Twist_Sample']) if (!existsSync(`public/theater3d/models/${f}.vrm`)) stop(`The 3D model ${f}.vrm is missing, and the live site needs it.`)

// 3. The checks on GitHub must have passed for exactly this commit.
const findRun = () => JSON.parse(read('gh', 'run', 'list', '--workflow', 'ci.yml', '--commit', sha, '--event', 'push', '--limit', '1', '--json', 'databaseId,status,conclusion,url'))[0]
let run = findRun()
for (let i = 0; !run && i < 6; i++) { await wait(5000); run = findRun() }
if (!run) stop('No CI run found for this commit.')
if (run.status !== 'completed') { console.log(`Waiting for the checks: ${run.url}`); show('gh', 'run', 'watch', String(run.databaseId), '--interval', '10', '--compact'); run = findRun() }
if (run.conclusion !== 'success') stop(`The checks did not pass (${run.conclusion || run.status}): ${run.url}`)
console.log(`✓ Checks passed for ${sha.slice(0, 7)}`)

// 4. Deploy.
const extra = (process.env.VERCEL_ARGS || '').split(/\s+/).filter(Boolean).map(a => a.replace(/^~(?=\/)/, homedir()))
if (!show('npx', 'vercel', 'deploy', '--prod', '--yes', ...extra)) stop('The deploy failed. The previous version is still live.')

// 5. Is the live site answering the way it should?
const checks = [
  ['/', 200, 'Start free'], ['/login.html', 200, 'Lantern'], ['/privacy.html', 200, 'Lantern'], ['/learn/', 200, 'HSK'], ['/sitemap.xml', 200, '<urlset'],
  ['/logan', 200, '安守仁Logan'], ['/api/links', 401], ['/api/state', 401], ['/api/login', 200], ['/assets/x.js', 302], ['/game/index.html', 302],
]
const check = async ([path, status, text]) => {
  try {
    const r = await fetch(SITE + path, { redirect: 'manual', signal: AbortSignal.timeout(15000), headers: { 'cache-control': 'no-cache' } })
    if (r.status !== status) return `${path} answered ${r.status}, expected ${status}`
    if (text && !(await r.text()).includes(text)) return `${path} does not contain "${text}"`
  } catch (e) { return `${path}: ${e.message}` }
}
let bad = []
for (let i = 0; i < 3; i++) { bad = (await Promise.all(checks.map(check))).filter(Boolean); if (!bad.length) break; await wait(4000) }
if (bad.length) stop(`${SITE} is live but not right:\n  ${bad.join('\n  ')}\nTo go back to the previous version: npx vercel rollback ${extra.join(' ')}`)
console.log(`✓ ${SITE} is live and answering (${checks.length} checks)`)
