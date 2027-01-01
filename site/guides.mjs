// Three pages that answer the questions people ask a search engine or an AI assistant before choosing an app.
// Keep them accurate: check what other apps do on their own sites, and update the date.
export const CHECKED = '29 December 2026'
const link = (href, t) => `<a href="${href}" rel="nofollow">${t}</a>`

export const APPS = [
  ['Lantern', 'Writing Chinese and having it graded, tone included', 'HSK 3 to 5', 'Not for beginners. No handwriting. A small word list. A new, one-person project.', '/'],
  ['Du Chinese', 'Reading and listening with graded stories and articles', 'Newbie to Master (six levels)', 'You read and listen; you do not write.', 'https://duchinese.net/'],
  ['SuperChinese', 'One structured course with a focus on speaking', 'Beginner to HSK 5', 'You follow its path rather than picking topics.', 'https://www.superchinese.com/'],
  ['HelloChinese', 'Starting from zero with game-like lessons', 'Best for beginners', 'Less to do once you are past the basics.', 'https://www.hellochinese.cc/'],
  ['Hack Chinese', 'Learning vocabulary by spaced repetition', 'Any, by word list', 'Vocabulary only.', 'https://www.hackchinese.com/'],
  ['Anki', 'Flashcards you control completely', 'Any', 'You build or find the decks, and set it up yourself.', 'https://apps.ankiweb.net/'],
  ['Skritter', 'Writing characters by hand', 'Any, with HSK decks', 'Handwriting and characters, not conversation.', 'https://skritter.com/'],
  ['Pleco', 'Looking up words', 'Any', 'A dictionary first, not a course. Most learners want it whatever else they use.', 'https://www.pleco.com/'],
]

export const guides = ({ esc, zh, cta, cards, stories, words, situations, repo }) => [
  {
    path: '/learn/best-apps-intermediate-chinese/', crumb: 'Best apps for intermediate Chinese',
    title: 'Best Apps for Intermediate Chinese (HSK 3–5): Which One for What',
    desc: 'An honest guide to Chinese apps after the beginner stage: which to use for reading, vocabulary, speaking, handwriting and writing messages, and when not to use ours.',
    body: `<h1>Best apps for intermediate Chinese, by what you need</h1>
<p class="lead">No single app takes you from HSK 3 to HSK 5. Pick one for your weakest skill, add a dictionary, and use both most days.</p>
<div class="note"><p><b>We make Lantern, one of the apps below.</b> We say where the others are the better choice. What each app does comes from its own website where it says so, checked ${CHECKED}. Who it suits and its weak spot are our opinion.</p></div>
<h2>Quick answer</h2>
<ul>
<li><b>You understand more than you can write or say:</b> Lantern. It makes you produce sentences and messages and tells you what to fix.</li>
<li><b>You need to read more:</b> Du Chinese.</li>
<li><b>You want one course to follow:</b> SuperChinese.</li>
<li><b>You keep forgetting words:</b> Hack Chinese, or Anki if you like to control everything.</li>
<li><b>You want to write characters by hand:</b> Skritter.</li>
<li><b>You are still a beginner:</b> HelloChinese. Come back at about HSK 2.</li>
<li><b>Everyone:</b> Pleco as the dictionary.</li>
</ul>
<h2>Side by side</h2>
<div class="scroll"><table class="wide"><thead><tr><th>App</th><th>Best for</th><th>Level</th><th>Weak spot</th></tr></thead><tbody>${APPS.map(([n, a, l, w, u]) => `<tr><th scope="row">${u === '/' ? `<a href="/">${n}</a>` : link(u, n)}</th><td>${a}</td><td>${l}</td><td>${w}</td></tr>`).join('')}</tbody></table></div>
<h2>When Lantern is the wrong choice</h2>
<ul>
<li>You are a beginner. Lantern assumes about 300 words.</li>
<li>You need every word on the official HSK list for an exam. Lantern teaches ${words} words chosen for daily use.</li>
<li>You want a human teacher. An AI grades your writing, and it can be wrong.</li>
<li>You want handwriting practice, or traditional characters. Lantern uses typing and simplified characters.</li>
</ul>
<h2>Two setups that work</h2>
<p><b>Mostly free:</b> Lantern for lessons, writing and review, plus Pleco to look things up.</p>
<p><b>If you also want to read a lot:</b> add Du Chinese, and spend about half your time reading.</p>
${cta('See if Lantern fits', 'Take the placement test. If it is too easy or too hard, you will know in a few minutes.')}`,
  },
  {
    path: '/learn/stuck-at-hsk-3-or-4/', crumb: 'Stuck at HSK 3 or 4',
    title: 'Stuck at HSK 3 or HSK 4? How to Get Past the Plateau',
    desc: 'Why Chinese stops feeling like progress around HSK 3 and HSK 4, how to tell which skill is holding you back, and a 30-minute daily plan to fix it.',
    body: `<h1>Stuck at HSK 3 or 4: how to get past the plateau</h1>
<p class="lead">The usual cause is practising recognition when you need recall. You know a word when you see it, so your app says you know it. Then someone speaks to you and it is gone.</p>
<h2>Find out what is holding you back</h2>
<p>Try these four checks with any short text at your level, such as <a href="/learn/stories/">one of these stories</a>.</p>
<div class="scroll"><table><thead><tr><th>Check</th><th>If you fail it</th></tr></thead><tbody>
<tr><td>Read it without pinyin.</td><td>You need more reading, at an easier level.</td></tr>
<tr><td>Have it read aloud and write down what you hear.</td><td>Your ear is behind your eyes. Do dictation.</td></tr>
<tr><td>Look at the English and say the Chinese.</td><td>You recognise words but can’t recall them. Stop doing multiple choice.</td></tr>
<tr><td>Text a reply to one of the characters.</td><td>You need to write to someone and be corrected.</td></tr>
</tbody></table></div>
<h2>Three changes that help</h2>
<h3>1. Produce before you check</h3>
<p>Cover the answer and type it. Getting it wrong first and then seeing the answer teaches you more than picking it from four options.</p>
<h3>2. Learn words in the sentence you would say</h3>
<p>Around HSK 4 many words share one English meaning. ${zh('帮忙')} and ${zh('帮助')} both mean “help”, but you say ${zh('帮助你')} and never ${zh('帮忙你')}. A word list can’t show you that. A sentence can.</p>
<h3>3. Match the tone to the person</h3>
<p>Correct Chinese can still sound rude or stiff. Learn how the same request changes for a boss, a courier and a friend: <a href="/learn/texting-in-chinese/">see examples</a>.</p>
<h2>A 30-minute day</h2>
<ul>
<li><b>10 minutes:</b> review old words by typing them, not by flipping cards.</li>
<li><b>10 minutes:</b> read or listen to one short story, then do four lines as dictation.</li>
<li><b>10 minutes:</b> write a few messages to someone and get them corrected, by a teacher, a language partner or an AI.</li>
</ul>
<p>If you only have ten minutes, do the writing. It is the part most people skip.</p>
${cta('Do all three in one place', 'Lantern was built for this stage by someone learning Chinese.')}
<h2>Useful next pages</h2>
${cards([['/learn/hsk-4-vocabulary/', 'HSK 4 vocabulary by topic', 'With example sentences'], ['/learn/stories/', `${stories} short stories`, 'HSK 3 to HSK 5'], ['/learn/best-apps-intermediate-chinese/', 'Which app for what', 'An honest comparison']])}`,
  },
  {
    path: '/learn/about-lantern/', crumb: 'About Lantern',
    title: 'About Lantern: Facts, Price, Levels and Limits',
    desc: 'What Lantern is, who it is for, what it costs, how the AI grading works, what it does not do, and who makes it. A plain fact sheet.',
    body: `<h1>About Lantern</h1>
<p class="lead">Lantern is a free, open-source web app for learning Mandarin Chinese at HSK 3 to HSK 5. Its main difference is a texting simulator: you message a boss, landlord, courier or friend in Chinese, an AI answers as that person, and your messages are graded for vocabulary, grammar and tone.</p>
<p class="small muted">Facts as of ${CHECKED}.</p>
<div class="scroll"><table><tbody>
<tr><th scope="row">For</th><td>English speakers who are past the beginner stage and stuck between HSK 3 and HSK 5</td></tr>
<tr><th scope="row">Price</th><td>Free. AI grading has a monthly allowance per account.</td></tr>
<tr><th scope="row">Works on</th><td>Phones, tablets and computers, in a web browser. There is no app-store version.</td></tr>
<tr><th scope="row">Topics</th><td>Everyday life, food, travel, business, social life, study and culture, and school subjects (maths, geography, science). Each has its own level.</td></tr>
<tr><th scope="row">Content</th><td>${words} course words, ${stories} short stories and ${situations} texting situations</td></tr>
<tr><th scope="row">Characters</th><td>Simplified, with pinyin</td></tr>
<tr><th scope="row">AI</th><td>Google Gemini grades free writing and plays the other person in texting practice</td></tr>
<tr><th scope="row">Source code</th><td><a href="${repo}">GitHub</a>, MIT licence</td></tr>
<tr><th scope="row">Made by</th><td>Logan, an engineer who is learning Chinese and makes videos about it</td></tr>
</tbody></table></div>
<h2>How the grading works</h2>
<p>In lessons, an answer that differs from the stored one goes to an AI judge, which accepts it if a native speaker would. In texting practice, each finished conversation gets scores for the task, vocabulary, grammar and register, meaning whether the tone fit the person and the channel, with corrections and reasons.</p>
<h2>What Lantern does not do</h2>
<ul>
<li>It does not teach complete beginners.</li>
<li>It does not cover the full official HSK word list, and it is not affiliated with the HSK exam.</li>
<li>It does not teach handwriting or traditional characters.</li>
<li>The AI can make mistakes. Treat its grade as a good second opinion.</li>
</ul>
<h2>Questions</h2>
<h3>Is Lantern really free?</h3><p>Yes. There is no paid plan and there are no ads.</p>
<h3>Do I need an account?</h3><p>For lessons and AI practice, yes, so your progress can sync. The stories, vocabulary and guides on this site need no account.</p>
<h3>What happens to my data?</h3><p>See the <a href="/privacy.html">privacy page</a>. You can delete your account and progress at any time in Settings.</p>
${cta('Try it', 'Start with the placement test, one topic at a time.')}`,
  },
]
