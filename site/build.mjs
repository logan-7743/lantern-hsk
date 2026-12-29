// Builds the public pages: the home page signed-out visitors see at / (welcome.html), everything under /learn/,
// robots.txt and sitemap.xml. Made from the course content in src/data, so new units and stories get a page by themselves.
// Runs at the end of `vite build` (see vite.config.js).
import { mkdirSync, writeFileSync, copyFileSync } from 'node:fs'
import { dirname, join } from 'node:path'
import { fileURLToPath } from 'node:url'
import { pinyin } from 'pinyin-pro'
import everyday from '../src/data/tracks/everyday.js'
import food from '../src/data/tracks/food.js'
import travel from '../src/data/tracks/travel.js'
import business from '../src/data/tracks/business.js'
import social from '../src/data/tracks/social.js'
import culture from '../src/data/tracks/culture.js'
import { SCENARIOS, CHANNELS } from '../src/data/scenarios.js'
import { EXAMPLES, TONE } from './texting.mjs'
import { COMMAS } from './commas.mjs'
import { guides } from './guides.mjs'

export const SITE = (process.env.SITE_URL || 'https://lantern-hsk.vercel.app').replace(/\/$/, '')
const REPO = 'https://github.com/logan-7743/lantern-hsk'
const here = dirname(fileURLToPath(import.meta.url))
const TRACKS = [everyday, food, travel, business, social, culture]
const LEVELS = [3, 4, 5]

const esc = s => String(s).replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;').replace(/"/g, '&quot;')
const slug = s => s.toLowerCase().replace(/[’']/g, '').replace(/&/g, 'and').replace(/[^a-z0-9]+/g, '-').replace(/^-|-$/g, '')
const zh = (s, tag = 'span') => `<${tag} class="zh" lang="zh-Hans">${esc(s).replace(/\n/g, '<br>')}</${tag}>`
const unitsOf = (t, l) => t.units.filter(u => u.level === l)
const wordsIn = units => units.reduce((n, u) => n + u.words.length, 0)

// Pinyin for the practice sentences (the words and stories carry their own). The course's own word list comes first;
// the converter fills in the rest, corrected for what it gets wrong here.
const KNOWN = new Map(TRACKS.flatMap(t => t.units.flatMap(u => u.words.map(([h, p]) => [h, p]))).filter(([h, p]) => h.length > 1 && !/[一不]/.test(h) && !/[;,/ ]/.test(p)))
const FIXED = { 时候: 'shíhou', 麻烦: 'máfan', 收拾: 'shōushi', 谢谢: 'xièxie', 饺子: 'jiǎozi', 勺子: 'sháozi', 包子: 'bāozi', 意思: 'yìsi', 名字: 'míngzi', 看看: 'kànkan', 晒晒: 'shàishai', 试试: 'shìshi',
  女朋友: 'nǚpéngyou', 朋友: 'péngyou', 清楚: 'qīngchu', 月亮: 'yuèliang', 热闹: 'rènao', 消息: 'xiāoxi', 活泼: 'huópo', 故事: 'gùshi', 点儿: 'diǎnr', 有点儿: 'yǒudiǎnr', 一点儿: 'yìdiǎnr', 早点儿: 'zǎo diǎnr', 快点儿: 'kuài diǎnr',
  东西: 'dōngxi', 小王: 'Xiǎo Wáng', 都: 'dōu', 吧: 'ba', 还: 'hái', 中国: 'Zhōngguó', 长城: 'Chángchéng', 春节: 'Chūnjié', 中秋节: 'Zhōngqiūjié', 汉语: 'Hànyǔ' }
export function sentencePinyin(tokens, written = tokens.join('')) {
  const text = tokens.join(''), all = pinyin(text, { type: 'array' })
  const commas = new Set(); { let n = 0; for (const c of written) if (c === '，') commas.add(n); else n++ }
  let i = 0
  const out = tokens.map(tok => {
    const n = [...tok].length, py = all.slice(i, i + n)
    for (let k = 0; k < n; k++) {
      const c = text[i + k], prev = text[i + k - 1]
      if (c === '得' && !'值觉获取'.includes(prev) && text[i + k + 1] !== '到') py[k] = 'de'
      if (c === '着' && prev === '不') py[k] = 'zháo'
    }
    i += n
    // An apostrophe separates a syllable that starts with a vowel (jiāo’ào).
    const word = FIXED[tok] || KNOWN.get(tok) || py.reduce((a, x) => a + (a && /^[aeoāáǎàēéěèōóǒò]/.test(x) ? '’' : '') + x, '')
    return word + (commas.has(i) ? ',' : '')
  }).join(' ')
  return out[0].toUpperCase() + out.slice(1)
}
export const written = tokens => COMMAS.get(tokens.join('')) || tokens.join('')

// Proves to Bing and others (IndexNow) that a list of new pages comes from this site. Public by design: see indexnow.mjs.
export const INDEXNOW = 'b7c1e0d94f5a4e2c8a63d17f20be9c58'
export const pages = []
function page({ path, title, desc, body, crumbs = [], ld = [], file, type = 'article' }) {
  const url = SITE + path
  const trail = [['Lantern', '/'], ...crumbs]
  const data = [...ld, ...(crumbs.length ? [{ '@type': 'BreadcrumbList', itemListElement: trail.map(([name, p], i) => ({ '@type': 'ListItem', position: i + 1, name, item: SITE + p })) }] : [])]
  const html = `<!DOCTYPE html>
<html lang="en">
<head>
<meta charset="UTF-8">
<meta name="viewport" content="width=device-width, initial-scale=1, viewport-fit=cover">
<title>${esc(title)}</title>
<meta name="description" content="${esc(desc)}">
<link rel="canonical" href="${url}">
<meta property="og:site_name" content="Lantern">
<meta property="og:type" content="${type}">
<meta property="og:title" content="${esc(title)}">
<meta property="og:description" content="${esc(desc)}">
<meta property="og:url" content="${url}">
<meta property="og:image" content="${SITE}/learn/og.png">
<meta property="og:image:width" content="1200">
<meta property="og:image:height" content="630">
<meta property="og:image:alt" content="Lantern: a texting exercise in Chinese with a correction to the tone">
<meta name="twitter:card" content="summary_large_image">
<meta name="theme-color" content="#f6f4ef" media="(prefers-color-scheme: light)">
<meta name="theme-color" content="#131211" media="(prefers-color-scheme: dark)">
<link rel="icon" type="image/png" sizes="192x192" href="/icons/icon-192.png">
<link rel="apple-touch-icon" href="/icons/apple-touch-icon.png">
<link rel="manifest" href="/manifest.webmanifest">
<link rel="stylesheet" href="/learn/site.css">
${data.length ? `<script type="application/ld+json">${JSON.stringify({ '@context': 'https://schema.org', '@graph': data }).replace(/</g, '\\u003c')}</script>\n` : ''}</head>
<body>
<div class="wrap">
<header class="top"><a class="brand" href="/"><i lang="zh-Hans">灯</i>Lantern</a>
<nav><a href="/learn/stories/">Stories</a><a href="/learn/">Vocabulary</a><a href="/learn/texting-in-chinese/">Texting</a><a href="/login.html">Sign in</a></nav></header>
<main>
${crumbs.length ? `<p class="crumbs">${trail.slice(0, -1).map(([n, p]) => `<a href="${p}">${esc(n)}</a> › `).join('')}${esc(trail.at(-1)[0])}</p>` : ''}
${body}
</main>
<footer><a href="/">Lantern</a><a href="/learn/">Free HSK resources</a><a href="/learn/about-lantern/">About</a><a href="/privacy.html">Privacy &amp; credits</a><a href="${REPO}">Source on GitHub</a></footer>
</div>
</body>
</html>
`
  pages.push({ path, title, desc, file: file || join(path, 'index.html'), html })
}
const cta = (title, text) => `<section class="cta"><h2>${title}</h2><p>${text}</p><p class="row"><a class="btn" href="/login.html#new">Practise free in Lantern</a></p></section>`
const cards = list => `<ul class="cards">${list.map(([href, t, s]) => `<li><a href="${href}"><b>${t}</b><span>${s}</span></a></li>`).join('')}</ul>`
const chat = (lines, who) => `<div class="chat">${lines.map(([from, z, p, e]) => `<div class="bub ${from}"><small>${from === 'me' ? 'You' : who}</small>${zh(z)}<small lang="zh-Latn">${esc(p)}</small><small>${esc(e)}</small></div>`).join('')}</div>`

// ---- Vocabulary: one page per level, and one per level and topic
const topicPath = (t, l) => `/learn/hsk-${l}-vocabulary/${slug(t.title)}/`
const levelPath = l => `/learn/hsk-${l}-vocabulary/`
const storyPath = s => `/learn/stories/${slug(s.title)}/`
const STORIES = TRACKS.flatMap(t => t.stories.map(s => ({ ...s, track: t }))).sort((a, b) => a.level - b.level)
const LEARN = ['Free HSK resources', '/learn/']

for (const l of LEVELS) {
  const topics = TRACKS.map(t => [t, unitsOf(t, l)]).filter(([, u]) => u.length)
  const n = topics.reduce((a, [, u]) => a + wordsIn(u), 0)
  page({
    path: levelPath(l),
    title: `HSK ${l} Vocabulary by Topic: ${n} Words with Pinyin | Lantern`,
    desc: `${n} HSK ${l} words grouped by real situations, with pinyin, English, example sentences and grammar notes. Free, no sign-up.`,
    crumbs: [LEARN, [`HSK ${l} vocabulary`, levelPath(l)]],
    body: `<h1>HSK ${l} vocabulary by topic</h1>
<p class="lead">${n} words at about HSK ${l}, grouped by where you would use them. Each topic page has pinyin, English, example sentences and a grammar note for every group of twelve.</p>
<p class="small muted">This is a selection for daily use based on the HSK 2.0 levels, not the complete exam list.</p>
${topics.map(([t, us]) => `<h2><a href="${topicPath(t, l)}">${esc(t.title)}</a></h2>
<p>${us.map(u => `<b>${esc(u.title)}:</b> ${zh(u.words.map(w => w[0]).join('、'))}`).join('<br>')}</p>`).join('\n')}
${cta('Do you know them, or only recognise them?', 'Lantern makes you recall and type each word, then brings it back just before you would forget it.')}`,
  })
  for (const [t, us] of topics) {
    const count = wordsIn(us), stories = STORIES.filter(s => s.track === t && s.level === l)
    const others = TRACKS.filter(x => x !== t && unitsOf(x, l).length)
    page({
      path: topicPath(t, l),
      title: `HSK ${l} ${t.title} Vocabulary: ${count} Words with Examples`,
      desc: `${count} HSK ${l} Chinese words for ${t.title.toLowerCase()} (${us.map(u => u.title.toLowerCase()).slice(0, 3).join(', ')}) with pinyin, English, example sentences and grammar.`,
      crumbs: [LEARN, [`HSK ${l} vocabulary`, levelPath(l)], [t.title, topicPath(t, l)]],
      body: `<h1>HSK ${l} ${esc(t.title)} vocabulary</h1>
<p class="lead">${count} Chinese words in ${us.length} groups, each with example sentences and one grammar point that the sentences use.</p>
${us.map(u => `<section id="${slug(u.title)}"><h2>${esc(u.title)}</h2>
<div class="scroll"><table><thead><tr><th>Chinese</th><th>Pinyin</th><th>English</th></tr></thead><tbody>${u.words.map(([h, p, e]) => `<tr><td class="zh" lang="zh-Hans">${esc(h)}</td><td lang="zh-Latn">${esc(p)}</td><td>${esc(e)}</td></tr>`).join('')}</tbody></table></div>
<h3>Example sentences</h3>
<ul class="ex">${u.sentences.map(([tok, en]) => `<li>${zh(written(tok) + (/\?$/.test(en) ? '？' : '。'))}<span lang="zh-Latn">${esc(sentencePinyin(tok, written(tok)) + (/\?$/.test(en) ? '?' : '.'))}</span><br><span class="muted">${esc(en)}</span></li>`).join('')}</ul>
${u.tip ? `<div class="note"><h3>Grammar: ${esc(u.tip.title)}</h3><p>${esc(u.tip.body)}</p>${u.tip.examples.map(([z, p, e]) => `<p>${zh(z)} <span class="muted small"><span lang="zh-Latn">${esc(p)}</span> ${esc(e)}</span></p>`).join('')}</div>` : ''}</section>`).join('\n')}
${stories.length ? `<h2>Read these words in a story</h2>${cards(stories.map(s => [storyPath(s), esc(s.title), zh(s.zh)]))}` : ''}
${others.length ? `<h2>More HSK ${l} topics</h2>${cards(others.map(x => [topicPath(x, l), esc(x.title), esc(x.blurb)]))}` : ''}
${cta('Make these words stick', `Lantern turns this list into short lessons: hear it, type it, build the sentence, and review it on schedule.`)}`,
    })
  }
}

// ---- Stories
page({
  path: '/learn/stories/',
  title: `${STORIES.length} Chinese Short Stories for HSK 3, 4 and 5 (Pinyin + English)`,
  desc: `${STORIES.length} free short dialogue stories in Chinese for HSK 3 to HSK 5 reading practice, each with characters, pinyin, English and comprehension questions.`,
  crumbs: [LEARN, ['Chinese short stories', '/learn/stories/']],
  body: `<h1>Chinese short stories for HSK 3 to HSK 5</h1>
<p class="lead">${STORIES.length} short dialogues with a small plot and usually a twist. Every line has characters, pinyin and English, with questions to check you followed it.</p>
${LEVELS.map(l => { const list = STORIES.filter(s => s.level === l); return `<h2>HSK ${l} stories</h2>${cards(list.map(s => [storyPath(s), esc(s.title), `${zh(s.zh)} · ${esc(s.track.title)}`]))}` }).join('\n')}
${cta('Hear them read aloud', 'In Lantern each story has audio for every line, dictation, and tap-to-look-up on every word.')}`,
})
STORIES.forEach((s, i) => {
  const lines = s.items.filter(x => x.zh), next = STORIES[(i + 1) % STORIES.length]
  const speakers = [...new Set(lines.map(x => x.s))].filter(Boolean)
  page({
    path: storyPath(s),
    title: `${s.title} (${s.zh}): HSK ${s.level} Chinese Story with Pinyin`,
    desc: `“${s.title}”, a short HSK ${s.level} Chinese story about ${s.track.title.toLowerCase()} for reading practice: ${lines.length} lines with characters, pinyin, English and questions.`,
    crumbs: [LEARN, ['Chinese short stories', '/learn/stories/'], [s.title, storyPath(s)]],
    ld: [{ '@type': 'LearningResource', name: `${s.title} (${s.zh})`, url: SITE + storyPath(s), inLanguage: 'zh-Hans', learningResourceType: 'Short story', educationalLevel: `HSK ${s.level}`, isAccessibleForFree: true, teaches: 'Chinese reading' }],
    body: `<h1>${esc(s.title)} ${zh(s.zh)}</h1>
<p class="lead">An HSK ${s.level} reading in ${lines.length} lines${speakers.length > 1 ? `, between ${speakers.map(x => `${zh(x)}${s.track.speakers?.[x] ? ` (${esc(s.track.speakers[x])})` : ''}`).join(' and ')}` : ''}.</p>
${s.items.map(x => x.zh
    ? `<div class="line">${x.s ? `<b lang="zh-Hans">${esc(x.s)}</b>` : ''}${zh(x.zh, 'p')}<p lang="zh-Latn">${esc(x.py)}</p><p class="muted">${esc(x.en)}</p></div>`
    : x.q ? `<div class="q"><b>${esc(x.q)}</b><ol type="A">${x.options.map(o => `<li>${esc(o)}</li>`).join('')}</ol><details><summary>Show the answer</summary><p>${'ABCD'[x.answer]}. ${esc(x.options[x.answer])}</p></details></div>` : '').join('\n')}
<h2>Keep going</h2>
${cards([[storyPath(next), `Next: ${esc(next.title)}`, `${zh(next.zh)} · HSK ${next.level}`], [topicPath(s.track, s.level), `HSK ${s.level} ${esc(s.track.title)} words`, 'The vocabulary behind this story'], ['/learn/stories/', 'All stories', `${STORIES.length} readings, HSK 3 to 5`]])}
${cta('Now listen to it', 'In Lantern this story has audio for every line. Tap any word for its meaning, then try it as dictation.')}`,
  })
})

// ---- Texting guide
const WHO = { boss: 'Ms Wang', landlord: 'Auntie Li', courier: 'Courier', friend: 'Friend', client: 'Client' }
page({
  path: '/learn/texting-in-chinese/',
  title: 'How to Text in Chinese: Messages for a Boss, Landlord or Friend',
  desc: 'Real-life Chinese text messages with pinyin and English: asking your boss for a day off, a broken air conditioner, a courier, a friend, a client. When to use 您 or 你.',
  crumbs: [LEARN, ['How to text in Chinese', '/learn/texting-in-chinese/']],
  body: `<h1>How to text in Chinese, and get the tone right</h1>
<p class="lead">Textbooks teach you to be correct. A message to your boss also has to sound right for your boss. Here are five everyday situations with messages you can adapt.</p>
<h2>Match your tone to the person</h2>
<div class="scroll"><table class="wide"><thead><tr><th>Who</th><th>You say</th><th>Opening</th><th>Useful phrases</th><th>Avoid</th></tr></thead><tbody>${TONE.map(r => `<tr>${r.map((c, i) => i ? `<td lang="${/[\u4e00-\u9fff]/.test(c) ? 'zh-Hans' : 'en'}">${esc(c)}</td>` : `<th scope="row">${esc(c)}</th>`).join('')}</tr>`).join('')}</tbody></table></div>
${EXAMPLES.map(x => `<section id="${x.id}"><h2>${esc(x.title)}</h2><p>${esc(x.tone)}</p>${chat(x.chat, WHO[x.id])}${x.slip ? `<div class="note"><h3>Why not ${zh(x.slip[0])}</h3><p lang="zh-Latn">${esc(x.slip[1])}</p><p>${esc(x.slip[2])}</p></div>` : ''}</section>`).join('\n')}
<h2>Practise it with someone who replies</h2>
<p>Lantern’s texting simulator puts you in ${SCENARIOS.length} situations like these. An AI plays the other person, then grades your vocabulary, your grammar and whether your tone fit. Some of them:</p>
<ul>${SCENARIOS.slice(0, 10).map(s => `<li>${esc(s.title)} <span class="muted small">(${CHANNELS[s.channel].label}, HSK ${s.level})</span></li>`).join('')}</ul>
${cta('Try one now', 'Write your side of the conversation in Chinese and see what a teacher would change.')}`,
})

// ---- Guides: which app, the plateau, about (site/guides.mjs)
const total = new Set(TRACKS.flatMap(t => t.units.flatMap(u => u.words.map(w => w[0])))).size
const GUIDES = guides({ esc, zh, cta, cards, stories: STORIES.length, words: total, situations: SCENARIOS.length, repo: REPO })
for (const g of GUIDES) page({ ...g, crumbs: [LEARN, [g.crumb, g.path]] })

// ---- Resource index
page({
  path: '/learn/',
  title: 'Free HSK 3, 4 and 5 Vocabulary and Reading | Lantern',
  desc: `Free intermediate Chinese resources: HSK 3, 4 and 5 vocabulary by topic, ${STORIES.length} short stories with pinyin and English, and a guide to texting in Chinese.`,
  crumbs: [LEARN],
  body: `<h1>Free resources for HSK 3, 4 and 5</h1>
<p class="lead">For learners who have finished the beginner apps and still can’t follow a conversation. Everything here is free to read without an account.</p>
${LEVELS.map(l => `<h2><a href="${levelPath(l)}">HSK ${l} vocabulary by topic</a></h2>${cards(TRACKS.filter(t => unitsOf(t, l).length).map(t => [topicPath(t, l), esc(t.title), `${wordsIn(unitsOf(t, l))} words`]))}`).join('\n')}
<h2>Reading and writing</h2>
${cards([['/learn/stories/', `${STORIES.length} Chinese short stories`, 'Characters, pinyin, English and questions'], ['/learn/texting-in-chinese/', 'How to text in Chinese', 'Boss, landlord, courier, friend, client'], ...GUIDES.map(g => [g.path, esc(g.crumb), { 'Stuck at HSK 3 or 4': 'Find the weak skill and fix it', 'About Lantern': 'Price, levels and limits' }[g.crumb] || 'Honest, by skill'])])}
${cta('Study it properly', 'Lessons that make you recall and type, dictation, spaced review, and a texting simulator graded by AI.')}`,
})

// ---- Home page (served at / to signed-out visitors by middleware.js)
const pick = l => STORIES.find(s => s.level === l)
page({
  path: '/', file: 'welcome.html', type: 'website',
  title: 'Lantern: Free HSK 3–5 Chinese App for the Intermediate Plateau',
  desc: 'Stuck between HSK 3 and HSK 5? Lantern makes you recall and type Chinese, trains your ear with stories and dictation, and grades the messages you write. Free and open source.',
  ld: [
    { '@type': 'WebSite', name: 'Lantern', url: SITE + '/' },
    { '@type': 'WebApplication', name: 'Lantern', url: SITE + '/', applicationCategory: 'EducationalApplication', operatingSystem: 'Any (web browser)', inLanguage: 'en', description: 'A free, open-source app for learning Mandarin at HSK 3 to HSK 5, with a texting simulator that grades vocabulary, grammar and tone.', isAccessibleForFree: true, featureList: ['Texting simulator graded by AI for vocabulary, grammar and register', 'Free-form answers checked by an AI judge', 'Short stories with audio and dictation', 'Spaced review', 'Placement test for each topic'], audience: { '@type': 'EducationalAudience', educationalRole: 'student', audienceType: 'Intermediate Mandarin learners, HSK 3 to HSK 5' }, offers: { '@type': 'Offer', price: '0', priceCurrency: 'USD' }, sameAs: [REPO] },
  ],
  body: `<section class="hero"><div>
<h1>Get past the HSK 3–5 plateau</h1>
<p class="lead">You know the words when you see them. Lantern makes you say, type and hear them until you can use them. Free and open source.</p>
<p class="row"><a class="btn" href="/login.html#new">Start free</a><a class="btn ghost" href="/learn/stories/">Read a story first</a></p>
</div>
<div class="chat" aria-label="Example of a graded message">
<div class="bub me"><small>You, to your boss</small>${zh('你好，我周五不来。')}<small>Hello, I’m not coming on Friday.</small></div>
<div class="fix"><p><b>Grammar: fine. Tone: too blunt.</b></p><p class="small muted">It tells your boss instead of asking. Use ${zh('您')}, give a reason, and ask.</p><p>${zh('王总您好，我家里有点事，周五想请一天假，可以吗？')}</p></div>
</div></section>
<h2>What you do in Lantern</h2>
<h3>Text someone who answers back</h3>
<p>Ask your boss for a day off, sort out a parcel with a courier, move a client meeting. An AI plays the other person, then grades your vocabulary, your grammar and whether your tone fit. <a href="/learn/texting-in-chinese/">See example messages</a>.</p>
<h3>Recall, don’t just recognise</h3>
<p>Lessons make you type words, build sentences and take dictation. If your own translation differs from the stored answer but is still right, the AI judge accepts it. Words come back for review just before you would forget them.</p>
<h3>Start at your level in each topic</h3>
<p>Six topics move independently, so you can be at HSK 4 for food and HSK 3 for work. A placement test skips what you already know.</p>
<h3>Listen to how people really talk</h3>
<p>${STORIES.length} short stories with audio, original animated episodes, and a library of Chinese videos sorted by level. Tap any character for its meaning.</p>
<h2>Try it without an account</h2>
${cards([
    [storyPath(pick(3)), esc(pick(3).title), `${zh(pick(3).zh)} · HSK 3 story`],
    [storyPath(pick(4)), esc(pick(4).title), `${zh(pick(4).zh)} · HSK 4 story`],
    ['/learn/texting-in-chinese/', 'How to text in Chinese', 'Boss, landlord, courier, friend, client'],
    ...LEVELS.map(l => [levelPath(l), `HSK ${l} vocabulary`, 'By topic, with example sentences']),
  ])}
<p><a href="/learn/stuck-at-hsk-3-or-4/">Why people get stuck at HSK 3 or 4</a> · <a href="/learn/best-apps-intermediate-chinese/">How Lantern compares with other apps</a></p>
<h2>Questions</h2>
<h3>Is it free?</h3>
<p>Yes. AI grading costs money to run, so each account has a monthly allowance. Everything else has no limit, and the <a href="${REPO}">code is on GitHub</a>.</p>
<h3>Is it for beginners?</h3>
<p>No. Start here once you know roughly 300 words (about HSK 2) and basic sentence patterns.</p>
<h3>Does it cover the whole HSK exam list?</h3>
<p>No. It teaches ${total} words chosen for daily use at about HSK 3 to HSK 5, in depth. It works well next to an exam book.</p>
<h3>Which devices does it work on?</h3>
<p>Any phone or computer with a modern browser. You can add it to your home screen, and progress syncs between devices.</p>
${cta('Find your level', 'Take the placement test and start where it gets interesting.')}`,
})

export function buildSite(out) {
  const seen = new Set()
  for (const p of pages) {
    if (seen.has(p.path)) throw new Error('two pages at ' + p.path)
    seen.add(p.path)
    const f = join(out, p.file)
    mkdirSync(dirname(f), { recursive: true })
    writeFileSync(f, p.html)
  }
  copyFileSync(join(here, 'site.css'), join(out, 'learn/site.css'))
  copyFileSync(join(here, 'og.png'), join(out, 'learn/og.png'))
  writeFileSync(join(out, 'robots.txt'), `User-agent: *\nAllow: /\nDisallow: /api/\n\nSitemap: ${SITE}/sitemap.xml\n`)
  writeFileSync(join(out, 'sitemap.xml'), `<?xml version="1.0" encoding="UTF-8"?>\n<urlset xmlns="http://www.sitemaps.org/schemas/sitemap/0.9">\n${pages.map(p => `<url><loc>${SITE}${p.path}</loc></url>`).join('\n')}\n</urlset>\n`)
  // For assistants that look for it (Google says its search ignores this file). Links to plain pages, nothing extra.
  const main = pages.filter(p => !/^\/learn\/(stories\/.+|hsk-\d-vocabulary\/.+)/.test(p.path) && p.path !== '/')
  writeFileSync(join(out, 'llms.txt'), `# Lantern\n\n> Free, open-source web app for learning Mandarin Chinese at HSK 3 to HSK 5. Learners text a boss, landlord, courier or friend in Chinese; an AI plays the other person and grades vocabulary, grammar and tone. Not for complete beginners.\n\n## Pages\n${main.map(p => `- [${p.title.replace(' | Lantern', '')}](${SITE}${p.path}): ${p.desc}`).join('\n')}\n\n## Source\n- [GitHub](${REPO}): MIT licence\n`)
  writeFileSync(join(out, `${INDEXNOW}.txt`), INDEXNOW)
  return pages.length
}
