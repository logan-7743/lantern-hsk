# Lantern content spec

Lantern teaches Mandarin at HSK 3–4 (HSK 2.0 word lists) to English speakers.
Content is split into independent **tracks**. Each track is one file in
`src/data/tracks/<id>.js` that **default-exports** a single object.

## File shape

```js
// src/data/tracks/food.js
export default {
  id: 'food',                 // track id (matches file name)
  zh: '食',                   // one character used as the track icon
  title: 'Food & Dining',
  blurb: 'Ordering, flavours, cooking, eating out',   // <= 45 chars
  speakers: {                 // every story speaker -> pinyin
    小林: 'Xiǎo Lín',
    服务员: 'fúwùyuán',
  },
  units: [ /* 8 units: 4 at level 3 first, then 4 at level 4 */ ],
  stories: [ /* 6 stories: 3 at level 3, 3 at level 4 */ ],
}
```

### Unit

```js
{
  id: 'food-3a',              // <track>-<level><letter>, unique
  level: 3,                   // 3 or 4
  title: 'At the Restaurant', // short, title case
  tip: {                      // one grammar / usage point that this unit's sentences use
    title: 'Ordering with 来',
    body: '2–4 plain-English sentences explaining the point for an English speaker.',
    examples: [ ['来一碗米饭。', 'Lái yì wǎn mǐfàn.', "I'll have a bowl of rice."] ],  // 2–3 examples
  },
  words: [ ['菜单', 'càidān', 'menu'], ... ],          // exactly 12
  sentences: [ [['我', '饿', '了'], "I'm hungry."], ... ],  // exactly 5
}
```

## Rules

**Words**
- Use words from the official **HSK 2.0 level 3 list** for level-3 units and the **level 4 list** for level-4 units. A few very useful HSK 1–2 or HSK 5 words for the theme are OK (at most 2 per unit).
- **School Subjects is the exception to the HSK-list rule.** Its words are middle-school subject terms (三角形, 百分之, 赤道, 细胞), and many are not on the HSK 3–4 lists. Choose the term a Chinese middle-schooler uses in class, prefer one that is on an HSK list when there is a choice, and set level 3 or 4 by how hard the idea and the word are. The facts in its sentences and stories must be right: it is a school track.
- No duplicate hanzi within a track. Avoid words that are better suited to another track (see the track list below), but common overlap is fine.
- Pinyin: tone marks (ā á ǎ à, ǖ ǘ ǚ ǜ), syllables of one word written together (`xīhóngshì`), neutral tone unmarked (`kuàizi`, `rènwu`), lowercase except proper nouns. Use dictionary citation form (`bù kèqi` style sandhi is not needed in word entries: write `yīdìng`, `bùguò` as in a dictionary).
- English: short gloss, at most about 5 words, the most common meaning first; use `;` between senses; start verbs with "to".

**Sentences** (used for "build the sentence from tiles" and dictation)
- 3–9 tokens, each token a natural word (as a segmenter would split it). **No punctuation tokens.**
- Use at least one of the unit's words in each sentence; the rest of the vocabulary at or below the unit's level.
- Natural, useful, everyday sentences; the English is a natural translation.
- Where possible, use the unit's grammar tip in 2+ sentences.
- Each unit's guide also has an entry in `src/data/grammar.js` for the Grammar page: the pattern, three or more extra examples, and a common mistake where there is a clear one.

**Stories** (the learner's favourite feature: make them good)
- Original short dialogues with a little plot, a twist, humour or warmth, and recurring characters within the track.
- 9–14 items. Lines: `{ s: '小林', zh: '…。', py: 'Full sentence pinyin with punctuation.', en: 'Natural English.' }`
- 2–4 comprehension questions mixed in after the relevant lines: `{ q: 'English question?', options: ['A', 'B', 'C'], answer: 1 }` (index; vary the correct position; plausible distractors).
- Story pinyin: sentence case, punctuation, words joined as in the word list, **apply 一/不 tone sandhi as spoken** (`bú yào`, `yí ge`).
- Level 3 stories: mostly HSK 1–3 vocabulary. Level 4: HSK 1–4. Reuse the track's unit words heavily.
- Story object: `{ id: 's-<track>-<n>', level: 3, title: 'English Title', zh: '中文标题', items: [...] }`
- Every speaker used must be in `speakers`.

## The other steps of a unit

**Texting** (`src/data/unit-chats.js`): one situation per unit, keyed by the unit id. Same fields as a situation in `src/data/scenarios.js` (channel, register, title, who, role, me, brief, three goals, optional opener and subject), without id, track or level, plus `words`: 5 or 6 of that unit's words which the situation cannot be handled without. The channel should fit the topic: email and formal WeChat for work, texts for drivers, couriers and hotels, casual WeChat for friends.

**Scenes** (`src/data/scenes.js`): `{ id, ep, from, to, track, unit, title, zh, words, questions }`. `from` and `to` are the first and last cue (`i`) of the scene in `public/theater-video/series-ep0<ep>.subs.json`; a scene runs 25 to 100 seconds, makes sense on its own and never overlaps another. `words` are course words that are said in it (the app asks "How do you say …?" for up to three before the real questions). `questions` are 2 to 4 multiple-choice questions, in English, about what happens in the scene, each answerable only by someone who understood the Chinese. A unit gets a scene only when the topic really fits.

## Tracks (theme ownership)

| id | zh | title | owns themes |
|---|---|---|---|
| everyday | 日 | Everyday Life | home, chores, clothes, shopping, money, weather, routines, the body & health |
| food | 食 | Food & Dining | restaurants, ordering, flavours, cooking, ingredients, drinks, table manners |
| travel | 旅 | Travel & Transport | directions, transport, airports, hotels, sightseeing, visas, maps, emergencies |
| business | 商 | Business & Work | office, jobs, meetings, interviews, salary, companies, economy, negotiation, email |
| social | 友 | Social Life | friends, family, relationships, emotions, personality, parties, hobbies, sports |
| culture | 文 | Study & Culture | school, learning languages, media, arts, history, festivals, nature & environment, society |
| school | 科 | School Subjects | what is taught in class: arithmetic, shapes & measuring, fractions & graphs, the map, countries & climate, weather & space, living things & the body, matter & experiments |

**Books** (`src/data/books/<id>.js`, listed in `src/data/books/index.js`)

A book is a long story in chapters, shown first on the Stories page. Only use a story that is in the public domain, and write the text yourself: never paste in a published translation or a modern adaptation.

```js
export default {
  id: 'xiyouji', zh: '西游记', title: 'Journey to the West', sub: 'Volume 1: The Monkey King', level: 5, blurb: '...',
  speakers: { '悟空': 'Wùkōng' },        // every speaker in any chapter -> pinyin
  voices: { '悟空': 'm1' },              // every speaker -> a voice role from src/lib/voices.js
  chapters: [{ id: 'xyj-01', n: 1, zh: '石猴出世', title: 'The Stone Monkey',
    words: [['瀑布', 'pùbù', 'waterfall']],   // about 12 new words, in the order they appear
    items: [ /* the same lines and questions as a story */ ] }],
}
```

- About 55 lines a chapter, 8–45 characters a line, roughly half dialogue, 4 questions spread through it.
- Videos for a chapter go in `<id>-videos.js`: the item shape of `src/data/media.js` plus `chapter` (and `also` for other chapters it covers). Official uploads only, checked by oEmbed.
- `tests/unit/books.test.js` checks the shape.
