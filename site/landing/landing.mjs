// The home page body (served at / to signed-out visitors). Its own look is in landing.css; nothing here is shared with /learn/.
// The chat demo is canned and needs no script: radio buttons choose the person and the reply, and CSS shows the matching result.
// It is the first of four panels in the hero; landing.js slides between them.

// One conversation per person: their message, then two ways to answer. Lines are [中文, pinyin, English].
// Grades are [vocabulary, grammar, tone]. Everything here is written by hand and labelled as an example on the page.
const TALKS = [
  { id: 'boss', name: '王总', py: 'Wáng zǒng', role: 'Your boss',
    opener: ['周五下午有个会，你也来。', 'Zhōuwǔ xiàwǔ yǒu ge huì, nǐ yě lái.', 'Meeting on Friday afternoon. Join us.'],
    ways: [
      { label: 'Blunt', me: ['我不来，我有事。', 'Wǒ bù lái, wǒ yǒu shì.', 'I’m not coming, I have something on.'],
        them: ['什么事这么重要？', 'Shénme shì zhème zhòngyào?', 'What’s so important?'],
        grade: [80, 95, 28], verdict: 'Correct. And rude.', why: 'You turned down your boss flat. Give a reason, use 您, and ask.' },
      { label: 'Polite', me: ['王总，我周五家里有事，想请半天假，您看可以吗？', 'Wáng zǒng, wǒ zhōuwǔ jiālǐ yǒu shì, xiǎng qǐng bàn tiān jià, nín kàn kěyǐ ma?', 'Ms Wang, I have a family matter on Friday. Could I take half a day off?'],
        them: ['可以，家里的事要紧。', 'Kěyǐ, jiālǐ de shì yàojǐn.', 'Of course. Family matters come first.'],
        grade: [88, 95, 96], verdict: 'Correct, and it fits.', why: 'Her title, a reason, 您, and a question at the end.' },
    ] },
  { id: 'landlord', name: '李阿姨', py: 'Lǐ āyí', role: 'Landlady',
    opener: ['房子住得怎么样？', 'Fángzi zhù de zěnmeyàng?', 'How are you finding the flat?'],
    ways: [
      { label: 'Blunt', me: ['空调坏了，你快点来修。', 'Kōngtiáo huài le, nǐ kuài diǎn lái xiū.', 'The air con is broken. Hurry up and fix it.'],
        them: ['我这两天没空。', 'Wǒ zhè liǎng tiān méi kòng.', 'I’m busy for the next couple of days.'],
        grade: [84, 95, 35], verdict: 'Correct. Sounds like an order.', why: '快点 rushes her. Say hello, then ask with 麻烦您.' },
      { label: 'Polite', me: ['李阿姨您好，空调坏了，麻烦您找人来看一下，可以吗？', 'Lǐ āyí nín hǎo, kōngtiáo huài le, máfan nín zhǎo rén lái kàn yíxià, kěyǐ ma?', 'Hello Auntie Li, the air con is broken. Could you please get someone to look at it?'],
        them: ['好的，你明天下午在家吗？', 'Hǎo de, nǐ míngtiān xiàwǔ zài jiā ma?', 'OK. Are you home tomorrow afternoon?'],
        grade: [90, 95, 95], verdict: 'Correct, and she’s on it.', why: '麻烦您 (“may I trouble you”) turns an order into a request.' },
    ] },
  { id: 'friend', name: '小雨', py: 'Xiǎoyǔ', role: 'Friend',
    opener: ['周六一起吃火锅呀？', 'Zhōuliù yìqǐ chī huǒguō ya?', 'Hotpot together on Saturday?'],
    ways: [
      { label: 'Stiff', me: ['您好，非常感谢您的邀请。', 'Nín hǎo, fēicháng gǎnxiè nín de yāoqǐng.', 'Hello, thank you very much for your invitation.'],
        them: ['你怎么这么客气？', 'Nǐ zěnme zhème kèqi?', 'Why are you being so formal?'],
        grade: [82, 96, 34], verdict: 'Correct. For a client.', why: '您 puts distance between friends. Use 你 and keep it light.' },
      { label: 'Relaxed', me: ['好啊！我八点才下班，晚点到行吗？', 'Hǎo a! Wǒ bā diǎn cái xiàbān, wǎn diǎn dào xíng ma?', 'Sure! I don’t finish work till eight. OK if I’m a bit late?'],
        them: ['没事，等你！', 'Méi shì, děng nǐ!', 'No problem, I’ll wait for you!'],
        grade: [88, 95, 96], verdict: 'Correct, and it sounds like you.', why: 'Short, warm, and 啊 does the smiling.' },
    ] },
]
// Stills from the series (public/watch), with the line that is spoken over each one: [file, width, episode, line, what is in the picture].
const STILLS = [
  ['fork', 765, 'Episode 1', ['Ummm……老板，请吻……你有叉子吗？', 'Ummm… lǎobǎn, qǐng wěn… nǐ yǒu chāzi ma?', 'Ummm… boss, please kiss… do you have a fork?'], 'A tired foreigner in a corduroy jacket at a night noodle stall, neon towers behind him'],
  ['chili', 794, 'Episode 5', ['医生说……不能吃辣！', 'Yīshēng shuō… bù néng chī là!', 'The doctor said… no spicy food!'], 'A smiling hotpot owner tips a huge bowl of dried chillies into the pot while two hands try to stop him'],
  ['panda', 940, 'Episode 5', ['它叫滚滚。别吵，它在上班。', 'Tā jiào Gǔngun. Bié chǎo, tā zài shàngbān.', 'Its name is Gungun. Keep it down, it’s at work.'], 'A panda fast asleep on its back on a log platform in a bamboo forest'],
]
const SKILLS = [['词', 'Vocabulary'], ['法', 'Grammar'], ['气', 'Tone']]
const COLORS = { everyday: '#a84900', food: '#c2321e', travel: '#0070b0', business: '#5656d0', social: '#b02a7a', culture: '#0f7a68', school: '#4d7a12' }
const LEVEL = { food: 4, everyday: 4, social: 4, travel: 3, business: 3, culture: 3, school: 3 } // an example learner

export function landing({ esc, tracks, stories, storyPath, words, repo }) {
  const line = ([z, p, e]) => `<span class="zh" lang="zh-Hans">${esc(z)}</span><span class="py" lang="zh-Latn">${esc(p)}</span><span class="en">${esc(e)}</span>`
  // Chinese inside an English sentence gets its language marked, so phones and screen readers treat it as Chinese.
  const mixed = s => esc(s).replace(/[\u4e00-\u9fff]+/g, m => `<span class="zh" lang="zh-Hans">${m}</span>`)
  const level = n => (n >= 85 ? 'great' : n >= 70 ? 'good' : n >= 50 ? 'mid' : 'low')

  const result = (t, w, k) => `<div class="out" data-way="${k}">
<div class="row me"><p class="bubble">${line(w.me)}</p></div>
<div class="row them reply"><i class="dots" aria-hidden="true"><b></b><b></b><b></b></i><p class="bubble">${line(w.them)}</p></div>
<div class="grade"><p class="verdict ${level(w.grade[2])}">${esc(w.verdict)}</p>
<ul>${SKILLS.map(([z, name], n) => `<li class="${level(w.grade[n])}"><span class="skill"><i lang="zh-Hans" aria-hidden="true">${z}</i>${name}</span><span class="bar" aria-hidden="true"><i style="width:${w.grade[n]}%"></i></span><b>${w.grade[n]}</b></li>`).join('')}</ul>
<p class="why">${mixed(w.why)}</p></div></div>`
  const demo = `<div class="demo" role="group" aria-label="Example: a text conversation and its grade">
<fieldset class="who"><legend class="hide">Who are you texting?</legend>${TALKS.map((t, i) => `<label><input type="radio" name="who" value="${t.id}" autocomplete="off"${i ? '' : ' checked'}><span class="face" lang="zh-Hans" aria-hidden="true">${t.name[0]}</span><span class="whom"><b lang="zh-Hans">${t.name}</b><small>${t.role}</small></span></label>`).join('')}</fieldset>
<div class="stage">${TALKS.map(t => `<div class="talk" data-who="${t.id}">
<div class="thread"><div class="row them"><p class="bubble">${line(t.opener)}</p></div>
<div class="outs">${t.ways.map((w, k) => result(t, w, k)).join('')}</div></div>
<fieldset class="ways"><legend>Tap a reply to see its grade</legend>${t.ways.map((w, k) => `<label><input type="radio" name="way-${t.id}" value="${k}" autocomplete="off"${k ? '' : ' checked'}><b>${w.label}</b><span lang="zh-Hans">${esc(w.me[0])}</span></label>`).join('')}</fieldset>
</div>`).join('')}</div>
</div>`
  const watch = `<div class="cinema">${STILLS.map(([f, w, ep, l, alt], i) => `<figure class="still s${i}"><div class="pic"><img src="/learn/watch-${f}.webp" width="${w}" height="780" loading="lazy" decoding="async" alt="${esc(alt)}"></div>
<figcaption><small>${ep}</small>${line(l)}</figcaption></figure>`).join('')}</div>`
  const typed = [...'我饿死了来一晚牛肉面']
  const listen = `<div class="app dictation"><p class="task">Type exactly what you hear</p>
<div class="hear" aria-hidden="true"><span class="speaker"><svg viewBox="0 0 24 24" width="40" height="40" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"><path d="M4 9.5v5h3.5L12 18.5v-13L7.5 9.5z" fill="currentColor"/><path d="M15.5 9a4 4 0 0 1 0 6M18 6.5a8 8 0 0 1 0 11"/></svg></span><span class="wave">${'<i></i>'.repeat(17)}</span></div>
<p class="field" lang="zh-Hans" aria-label="${typed.join('')}">${typed.map((c, i) => `<span aria-hidden="true" style="--n:${i}">${c}</span>`).join('')}</p>
<div class="fb"><b><i aria-hidden="true">!</i>So close: 90% caught</b><span class="tx" lang="zh-Hans">我饿死了来一<mark>碗</mark>牛肉面</span><span class="py" lang="zh-Latn">Wǒ è sǐ le. Lái yì wǎn niúròu miàn!</span><span>I’m starving. A bowl of beef noodles, please!</span>
<p>You wrote <s lang="zh-Hans">晚</s> (wǎn, “late”), not <span lang="zh-Hans">碗</span> (wǎn, “bowl”).</p></div></div>`
  const review = `<div class="app cards"><p class="task">Do you remember this one?</p>
<div class="flip"><div class="side front" aria-hidden="true"><span class="big" lang="zh-Hans">误会</span></div>
<div class="side back"><span class="big" lang="zh-Hans">误会</span><span class="py" lang="zh-Latn">wùhuì</span><span>misunderstanding</span><span class="eg"><span class="zh" lang="zh-Hans">也许只是个<b>误会</b>。</span><small>Maybe it’s just a misunderstanding.</small></span></div></div>
<div class="rates"><span class="again"><b>Again</b>10m</span><span class="hard"><b>Hard</b>15d</span><span class="ok"><b>Good</b>1mo</span><span class="easy"><b>Easy</b>3mo</span></div>
<p class="when">Good. You’ll see it again in a month.</p></div>`
  // [id, tab, time on screen, contents, the line under it]
  const PANELS = [
    ['text', 'Text', 9500, demo, 'A written example. In the app you type your own replies and an AI answers.'],
    ['watch', 'Watch', 9900, watch, 'An animated series with Chinese, pinyin and English captions. Best for ages 14 and up.'],
    ['listen', 'Listen', 6500, listen, 'Dictation marks the exact character you missed. You also type words and build sentences.'],
    ['review', 'Review', 6000, review, 'Say how hard a word was, and it comes back just before you would forget it.'],
  ]
  const showcase = `<div class="show" role="group" aria-roledescription="carousel" aria-label="What you do in Lantern">
<div class="stagebox">${PANELS.map(([id, , ms, body, note], i) => `<div class="panel${i ? '' : ' on'}" id="show-${id}" data-ms="${ms}">${body}<p class="note">${note}</p></div>`).join('\n')}</div>
<div class="bar-row"><div class="tabs" aria-label="Examples">${PANELS.map(([id, name]) => `<a href="#show-${id}" id="tab-${id}">${name}<i></i></a>`).join('')}</div>
<button class="toggle" type="button" aria-label="Pause the slideshow"><svg viewBox="0 0 24 24" width="18" height="18" fill="currentColor" aria-hidden="true"><path class="p1" d="M6 4h4v16H6zM14 4h4v16h-4z"/><path class="p2" d="M7 4l13 8-13 8z"/></svg></button></div></div>`

  const pick = l => stories.find(s => s.level === l)
  const bite = pick(3), sock = pick(4)
  const at = bite.items.findIndex(x => x.zh?.includes('好香')), quotes = bite.items.slice(at, at + 2)

  return `<section class="hero">
<div class="pitch"><h1><span>Get past the HSK 3–5 plateau</span> Your Chinese is correct. Your boss is still annoyed.</h1>
<p class="lead">Text a boss, a landlord or a friend in Chinese. An AI plays them, then grades your vocabulary, your grammar and your <b>tone</b>.</p>
<p class="go"><a class="btn" href="/login.html#new">Start free</a><span>Free and open source. Runs in your browser.</span></p></div>
<div class="try">${showcase}</div>
</section>

<section class="band">
<div class="say"><h2>HSK 4 at dinner, HSK 3 at work</h2>
<p>Most people are uneven. A test of about five minutes per topic finds your level in each one, and the topics move up separately.</p></div>
<ul class="shot topics" aria-label="Example levels by topic">${Object.entries(LEVEL).map(([id, l]) => { const t = tracks.find(x => x.id === id); return `<li><i lang="zh-Hans" aria-hidden="true" style="background:${COLORS[id]}">${t.zh}</i><b>${esc(t.title)}</b><span class="lv l${l}">HSK ${l}</span></li>` }).join('')}</ul>
</section>

<section class="band flip">
<div class="say"><h2>Then follow a story</h2>
<p>${stories.length} short stories with audio, from HSK 3 to HSK 5. In the app, tap any character for its meaning.</p></div>
<a class="tale" href="${storyPath(bite)}"><span class="tale-top"><b>${esc(bite.title)}</b><span class="zh" lang="zh-Hans">${esc(bite.zh)}</span><span class="lv l3">HSK 3</span></span>
${quotes.map(q => `<span class="quote"><small lang="zh-Hans">${esc(q.s)}</small>${line([q.zh, q.py, q.en])}</span>`).join('\n')}
<span class="more">Read this story now, no account needed</span></a>
</section>

<section class="free">
<h2>Look around without an account</h2>
<ul>${[
    ['/learn/stories/', `${stories.length} short stories`], [storyPath(sock), `${esc(sock.title)} (HSK 4 story)`],
    ['/learn/hsk-3-vocabulary/', 'HSK 3 vocabulary'], ['/learn/hsk-4-vocabulary/', 'HSK 4 vocabulary'], ['/learn/hsk-5-vocabulary/', 'HSK 5 vocabulary'],
    ['/learn/texting-in-chinese/', 'How to text in Chinese'], ['/learn/stuck-at-hsk-3-or-4/', 'Why people get stuck at HSK 3 or 4'], ['/learn/best-apps-intermediate-chinese/', 'Lantern and other apps, compared'],
  ].map(([href, t]) => `<li><a href="${href}">${t}</a></li>`).join('')}</ul>
</section>

<section class="faq">
<h2>Questions</h2>
<div><details><summary>Is it free?</summary><p>Yes. AI grading costs money to run, so each account has a monthly allowance. Everything else has no limit, and the <a href="${repo}">code is on GitHub</a>.</p></details>
<details><summary>Is it for beginners?</summary><p>No. Start here once you know roughly 300 words (about HSK 2) and basic sentence patterns.</p></details>
<details><summary>Do I need a Chinese keyboard?</summary><p>Not for texting: you can write in pinyin. For dictation and writing characters, turn on the pinyin keyboard that comes with your phone or computer.</p></details>
<details><summary>What if my answer is right, but not the one stored?</summary><p>In lessons, a different answer goes to an AI judge, which can accept it. It is usually right, not always.</p></details>
<details><summary>Does it cover the whole HSK exam list?</summary><p>No. It teaches ${words} words chosen for daily use at about HSK 3 to HSK 5, in depth. It works well next to an exam book.</p></details>
<details><summary>Which devices does it work on?</summary><p>Any phone or computer with a modern browser. You can add it to your home screen, and progress syncs between devices.</p></details></div>
</section>

<section class="last"><span lang="zh-Hans" aria-hidden="true">聊</span>
<h2>Send your first message</h2>
<p>Pick your level, text back, and see your grade.</p>
<p><a class="btn white" href="/login.html#new">Start free</a></p></section>`
}
