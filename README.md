# Lantern · HSK 3–5

[![CI](https://github.com/logan-7743/lantern-hsk/actions/workflows/ci.yml/badge.svg)](https://github.com/logan-7743/lantern-hsk/actions/workflows/ci.yml)

**An app that tells you your Chinese is correct, and that your boss would still be annoyed.** You text a boss, a landlord or a courier in Chinese; an AI plays the other person, then grades your vocabulary, your grammar and whether your tone fit.

**Use it free: [lanternhsk.com](https://lanternhsk.com)** · [42 short stories with pinyin](https://lanternhsk.com/learn/stories/) · [HSK 3–5 vocabulary by topic](https://lanternhsk.com/learn/) · [How to text in Chinese](https://lanternhsk.com/learn/texting-in-chinese/)

Lantern is for learners stuck between HSK 3 and HSK 5: independent topic tracks, lessons that make you recall and type, stories you can take down by ear line by line (scored by the characters you catch), spaced review and level-sorted videos.

![A message to a boss with correct grammar and the wrong tone, and a better version](site/og.png)

## Run it yourself

```bash
npm install
npm run dev        # http://localhost:5173
node scripts/validate.mjs   # check content files (pinyin is cross-checked with pinyin-pro)
```

## What's in it
- **7 tracks**: Everyday Life, Food & Dining, Travel & Transport, Business & Work, Social Life, Study & Culture, School Subjects.
  Each has 8 units (most run from HSK 3 to HSK 4; Everyday Life runs from HSK 4 to HSK 5) and its own progress, so tracks level up independently.
  School Subjects is middle-school maths, geography and science in Chinese: sums, shapes, the map, fractions, climate, the body, experiments. Its words are the ones a Chinese classroom uses, so many are outside the HSK lists.
- **A unit is more than its lessons**: besides Learn I, Learn II and the unit review, each unit's path has steps built on what you just learned: a drill of the unit's grammar point (its guide, sentences that use the pattern, then its examples as dictation), a story, a texting situation that needs those words (a business unit gets an email to a client, a travel unit a driver or a hotel), a scene from the animated series about the same topic with a quiz after it, a close look at a few of the characters (radical, the other words they make, then writing them), and a round on the heavy bag in the game with exactly those words. The extra steps open after Learn II and never block the next lesson. Which steps a unit has is worked out in `src/lib/stations.js`; the texting situations are in `src/data/unit-chats.js` and the scenes in `src/data/scenes.js`.
- **Review is part of every lesson**: a Learn lesson opens with up to three words from earlier lessons that are due, and the unit review is a Smart review: it picks this unit's words that need work, brings back weak words from earlier units of the track, and ends with the unit's sentences.
- **Test out**: any locked unit has a "Test out" button. Score 80% or more to skip ahead within that track.
- **Focus modes**: Mixed, Vocab, Listening, Speaking (mic scoring in Chrome), Writing (pinyin + characters via IME).
- **42 stories** (6 per track): dialogues with audio, pinyin/English toggles, tap-to-gloss words and comprehension questions.
- **A book in chapters**: the Stories page opens with 西游记 (Journey to the West), volume one, the Monkey King from the stone egg to the mountain, in six chapters of about 55 lines at HSK 4–5. It is our own retelling of a public-domain novel, written for this app, so the text is free to read and reuse like the rest of the repo. A chapter plays like a story (audio, tap any word, questions, dictation), ends with its twelve new words, and leads into the next one. Under each chapter are videos of the same part of the story: official YouTube uploads of CCTV's 1986 series and 1999 cartoon, embedded, never copied. The book is also read along the Study & Culture track: one chapter is a step on each of its last six units. A book is one file in `src/data/books/` plus a line in `src/data/books/index.js`; its videos are a second file in the same shape as `src/data/media.js` with a `chapter` id.
- **Texting simulator** (Texting page): you are dropped into a situation (ask your boss for a day off on WeChat, deal with a courier by text, email a client) and write your side in Chinese. An AI plays the other person, then grades you on handling the situation, vocabulary, grammar and register (did the tone fit the person and the channel). Situations live in `src/data/scenarios.js`; the server side is `api/chat.js`, which needs the hosted copy (Vercel AI Gateway).
- **First five minutes** (`src/components/Welcome.jsx`): a new account skips the dashboard. One question about level, then a short text conversation with a grade at the end, then a placement test or first lesson. The conversations are `FIRST_CHATS` in `src/data/scenarios.js`. Pinyin is accepted, for people without a Chinese keyboard.
- **Does it bring people back?** `node --env-file=.env.local scripts/stats.mjs` prints totals from the app's own database: how many new accounts got to a grade, and how many came back the next day, after a week and after a month. No third-party analytics.
- **What do learners say?** Learners can leave a note during a lesson, story or chat, or from the Feedback page, which lists their own notes and shows which are open and which are done. `node --env-file=.env.local scripts/feedback.mjs` prints the open notes from every account, without names or emails.
- **In lessons**: replay and "I don't know" sit beside Check (every multiple-choice question in the app has "I don't know"; it counts as a miss), and every question has a small Easy / Right / Hard rating. Ratings shape later lessons (easy words skip the teaching card, hard ones come back) and are listed in the Insights "Copy analytics" report.
- **Look up anything**: tap any Chinese character in ordinary text, or in a flashcard's example sentence, or press and hold one on a button, tile or card, for the word it belongs to: pinyin, meaning, each character on its own, ▶ and **+ Review**. Course words are scheduled for review; any other word goes to a "Saved words" flashcard deck. The pop-up is `src/components/Lookup.jsx`; it reads the text under your finger, so new screens need no extra code. Story lines underline every word, grouped by the line's own pinyin (`src/lib/words.js`), and names are explained as names.
- **Word map** (Characters page): one character in the middle and the everyday words it builds around it (理: 理由, 管理, 心理 …). Study them, hop to another character's map, then test yourself: how many can you name? The ones you miss become a quick set of flash cards, which are practice only and don't change the review schedule. A word shows up to two example sentences, with pinyin and English, when the course already has some (`src/lib/examples.js`); nothing is made up for the rest. Words are in `src/data/families.js`, plus any course word with that character.
- **Radicals** (Characters page): the 48 most useful ones, each with its Chinese nickname, what it hints at and characters to spot it in, plus a quiz that asks about the ones you don't know yet and ends with flash cards of the ones you missed. They are in `src/data/radicals.js`.
- **Writing** (Characters page): watch the strokes, trace them, then write the character from memory with a finger or mouse. Each stroke is checked for shape, direction and order. Characters from words you have studied come first, and each one returns after 1, 3, 7, 16 … days (`src/lib/writing.js`). It uses [Hanzi Writer](https://hanziwriter.org); `site/strokes.mjs` copies the stroke files for the course's 838 characters into the build.
- **What did they say?** (Watch page): a few seconds of a real YouTube video play and stop, and you pick the line out of four or type it. Replay it, slow it down, or say you don't know; then you see the line with pinyin, English and what you missed, and missed lines come back at the end. The lines are cut from the videos' timed subtitles (`src/lib/clips.js`), so each is a complete thought of 2–7 seconds, chosen by how much of it you should know. Many of these videos have subtitles in the picture, so the picture is covered until you answer. The subtitle files are other people's transcripts and are not in this repo: without your own in `public/subs`, the page says there are no clips.
- **Game** (嘴炮 Trash Talk, `public/game/`): a town where reviews are training. Hit the bag, lift, wrestle, run and spar by recalling words; block all eight compass directions by ear; order noodles, close a contract, chase a monkey; win fights by typing comebacks with the right tones. It picks words from your own review history and hands every answer back to the schedule (`src/lib/game.js`), so it can stand in for flash cards. Humor is about TV-14. Stats, money and endings stay in one browser. A unit's Train step opens a heavy-bag round with that unit's words and ticks the step when the round ends (`zp-focus` and `zp-done`, see `src/lib/stations.js`). Training follows the track you are on (changeable in the gym), hard activities say which track and units prepare you for them, the cinema plays the same scenes as the lessons, the noodle shop's menu changes every visit with repeat orders costing more, and ← Lantern leads back to the app. The walkable 3D street is left out of the app's copy. After changing the game, `node scripts/game.mjs /path/to/lantern-game` copies it in; its drawings and voices are not in this repo, and without them it runs silent.
- **Theater**: an animated series and short episodes with the captions outside the picture, so every word can be tapped and Chinese, pinyin and English can each be hidden. Switch on **Dictation** at any moment and the film stops after each spoken line for you to type it, then shows which characters you missed; switch it off and the film just plays on. Lines spoken in English, and lines that a sign or word card in the picture gives away, are not asked. The rules are in `src/lib/dictation.js`, the player in `src/components/TheaterVideo.jsx` and `TheaterDictation.jsx`.
- **What you get wrong** (Insights page): every graded answer in the app goes into one record, whatever screen it came from: lessons, flash cards, stories, theater, videos, texting corrections, tests, characters. It keeps what you answered instead, "I don't know" separately from a wrong answer, and first tries separately from second ones. Insights shows what you miss most and what you mix it up with, accuracy by skill and HSK level (only once there are 10 answers of a kind), and a button to practise the words. The code is `src/lib/answers.js`; a new screen reports an answer with one call to `answered({ … })`. "Copy analytics" includes it, so you can hand the report to an AI.
- **Grammar homework** (Grammar page): the course's 56 grammar points, by HSK level, track and status. Each one has the pattern, an explanation, five or more examples with audio and usually a common mistake; then a drill; then homework: write three sentences of your own and hand them in. An AI teacher checks each for the pattern and the grammar, with a correction and a short reason, and you can fix the marked ones. Drafts and everything handed in are kept and synced. Without the AI (offline, signed out, allowance used up) nothing is marked wrong: the sentences are saved, you see only whether the pattern is there, and you can have them checked later. One point is suggested as today's homework. The extra examples are in `src/data/grammar.js`, the logic in `src/lib/homework.js`, the server side in `api/homework.js`.
- **Guides**: a grammar/usage tip per unit, shown at the start of Learn I and from the unit's 📖 button.
- Spaced-repetition review per track, XP, streak, daily goal, progress page, light/dark themes, sound effects.

## Tests and deploys
| Command | What it does |
| --- | --- |
| `npm test` | Unit tests (`tests/unit`): review scheduling, merging progress from two devices, building every lesson, placement, sign-in tokens, who may open what, AI spending caps. About a second, no database or keys needed. |
| `npm run validate` | Checks the course content and placement questions against their specs. |
| `npm run test:browser` | A few phone-sized journeys through the built app (`tests/browser`), with Playwright and your installed Chrome. Run `npm run build` first. |
| `npm run check` | All of the above, plus the build. |
| `npm run deploy` | Puts the current commit live. |

GitHub runs the same checks on every push to `main` and every pull request (`.github/workflows/ci.yml`). `npm run deploy` refuses to go ahead unless the commit is pushed and its checks passed there; afterwards it tests the live site and, if something is wrong, prints the command that brings the previous version back. Deploys start from a computer rather than from GitHub because the live site needs files that are not in this repo (listed below). For your own copy, set `SITE_URL` and `VERCEL_ARGS` in `.env.local`.

When you fix a bug, add the test that would have caught it.

## Content
Content lives in `src/data/tracks/*.js`. The format is in [docs/CONTENT_SPEC.md](docs/CONTENT_SPEC.md).
Each unit's texting situation is an entry in `src/data/unit-chats.js`, and a scene of the series can be attached to a unit in `src/data/scenes.js`; both formats are in the content spec, and `npm test` checks them against the course.
To add a track, create a file and import it in `src/data/index.js`.
Progress is stored in the browser's localStorage (`lantern-hsk-v2`).

## Public pages and search
`vite build` also writes plain HTML pages that anyone, and any search engine, can read without an account: the home page shown at `/` to visitors who are not signed in, everything under `/learn/`, `robots.txt` and `sitemap.xml`. They are generated from the course content by `site/build.mjs`, so a new unit or story gets its page on the next build. The home page has its own files in `site/landing/`; its chat demo is a written example that runs on CSS alone, with no AI call, and `landing.js` only slides between the four panels beside the headline. Set `SITE_URL` when building for another domain; it is used for canonical links and the sitemap. Practice sentences are stored without punctuation, so a new one that needs a comma goes in `site/commas.mjs`. After adding or changing one, run `node scripts/build-examples.mjs`, which writes them out with pinyin for the word map (`src/data/written.js`); a unit test fails if you forget. The guides (which app, the plateau, about) are in `site/guides.mjs`; check the facts about other apps when you edit it. After a deploy that changes these pages, `node site/indexnow.mjs` tells Bing and other IndexNow search engines.

## Hosting a copy with accounts
Run locally, the app needs no sign-in and keeps progress in the browser. Deployed (Vercel + a Postgres database), the app sits behind a sign-in and each account has its own progress, synced between devices.

- `DATABASE_URL`: Postgres connection string. The tables are created on first use.
- `SESSION_SECRET`: a long random string that signs the sign-in cookie.
- `LANTERN_USER` and `LANTERN_PASS_HASH` (`salt:hash`, scrypt): the owner's sign-in with a password. Leave both out if the owner uses Google (`OWNER_EMAIL`, below). The owner's progress is the row `me`.
- `LANTERN_KEY`: a bearer key that acts as the owner, for scripts and for syncing a localhost copy.
- `SIGNUP`: who may create an account. Unset or `closed` = nobody, `open` = anyone, any other value = an invite code people must type on the sign-in page.

- `GOOGLE_CLIENT_ID`: turns on "Continue with Google". It is the web client id from Google Cloud (Google Auth Platform, Clients), with `https://<your-site>/login.html` listed under Authorized redirect URIs. No client secret is used: the button sends the whole page to Google and back (no pop-up, so ad blockers and pop-up blockers cannot break it), and the server asks Google who the returned token belongs to and which app it was issued for.
- `OWNER_EMAIL`: the Google account that signs in as the owner. The live site uses only this for the owner, with no owner password.
- `RESEND_API_KEY` (and `MAIL_FROM` once a sending domain is verified): turns on "Forgot your password?". The emailed link works once, for an hour, and a reset signs out every older session.
- `LINKS_KEY`: a long random string that lets a script read the tap counts of the links page (`public/logan/`, a small link-in-bio page; delete the folder in your own copy). `GET /api/links` with `Authorization: Bearer <key>` returns the last 90 days; without the variable, reading is off. Counts are per link per day, with nothing about who tapped. The owner's own visits are counted apart, under `owner`. The same counter holds how often the home page, the `/learn/` pages and the sign-in page are opened (`page_home`, `page_learn`, `page_signin`).
- `STUDIO_KEY`: a long random string that turns on `/studio`, a private page with the owner's channel numbers. Only the owner's account can open it; everyone else gets a 404. `node --env-file=.env.local scripts/studio-push.mjs data.json` uploads the numbers, and `api/_studio.js` lists the only fields that are sent (add `--dry-run` to see them first). Leave the key out if you don't need it.
- `AI_CAP_USER`, `AI_CAP_ALL`, `AI_CAP_OWNER`: monthly AI spending caps in dollars (defaults 2, 10 and 10). `AI_CAP_NEW` (default 0.25) is an account's limit for its first 24 hours, so a batch of throwaway accounts cannot use up the shared budget at once. Each AI call is priced from its token counts (`api/_budget.js`); an account that reaches its cap, or everyone once the shared cap is reached, gets a plain message and the rest of the app keeps working. Settings shows what you have used.

Other people sign up with Google or with an email and a password (stored as a scrypt hash) and can delete their account, with all its progress, from Settings. **Sign out everywhere** in Settings ends every session of an account, for a lost phone or a shared computer. `public/privacy.html` is the privacy page and credits, open without signing in. On a hosted copy the caption files for other creators' videos are served to the owner only; everyone else gets the plain embedded videos.

Safety notes for a hosted copy: every AI call sets aside its largest possible cost before it runs, so the caps hold even with many calls at once; requests from other websites cannot sign anyone in or change data; network addresses are only stored as keyed hashes for rate limiting; and `vercel.json` sends a Content-Security-Policy, so a new outside script, frame or API has to be added there. The code is `api/login.js`, `api/_session.js`, `api/_budget.js` and `api/state.js`.

## Not included in this repo
- `public/subs/`: caption files for the Watch & Listen videos. They are transcripts of other creators' videos, so they are kept out; `scripts/import-captions.mjs` and `scripts/build-subs.mjs` rebuild them.
- `public/dict/`: the look-up dictionary, a trimmed copy of [CC-CEDICT](https://cc-cedict.org) (CC BY-SA 4.0). Rebuild it with the two commands at the top of `scripts/build-dict.mjs`. Without it, look-up still works for course words.
- `public/theater3d/models/*.vrm`: the two sample character models. Sources and licences are in `public/theater3d/models/CREDITS.txt`.
- `public/game/assets/`: the game's drawings and voices.
- `public/watch/`: the animated series with captions in the picture, as plain pages for sharing.
- `public/series/`: the same episodes without captions, for the player in the app. `scripts/series.mjs` makes them. Without them the Theater says the video isn't available.
- `.env.local`: keys for text-to-speech, the database and sign-in. See `.env.local.example`.

## License

MIT, see [LICENSE](LICENSE). Third-party data and models keep their own licences (CC-CEDICT is CC BY-SA 4.0; the stroke data comes from [Make Me a Hanzi](https://github.com/skishore/makemeahanzi) and Arphic Technology under the Arphic Public License, published with the site at `/strokes/ARPHICPL.TXT`; see `public/theater3d/models/CREDITS.txt`).
