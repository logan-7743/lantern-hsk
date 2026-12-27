# Placement test item spec

Each track has an adaptive placement test that estimates the learner's level **in that track's topic**
on the HSK 2.0 scale, from HSK 2 to HSK 5. Items live in `src/data/placement/<track>.js`:

```js
export default {
  track: 'food',
  items: [ /* 48 items: 12 per level for levels 2, 3, 4, 5 */ ],
}
```

## Per level (12 items each, levels 2, 3, 4, 5)

| skill | type | count | fields |
|---|---|---|---|
| vocab | `meaning` | 2 | `zh` (word), `py` (word pinyin), `options` = 4 English glosses |
| vocab | `reverse` | 2 | `en` (English gloss), `options` = 4 hanzi words |
| listening | `listen` | 3 | `audio` (one Chinese sentence, read aloud by TTS, not shown), `options` = 4 English meanings |
| reading | `reading` | 2 | `zh` (1–3 sentence passage), `q` (English question), `options` = 4 English answers |
| grammar | `cloze` | 3 | `zh` (sentence with exactly one `＿＿` blank), `en` (English translation of the full sentence), `options` = 4 Chinese words/particles |

Every item: `{ level, skill, type, ...fields, options: [4 strings], answer: <index 0-3> }`.

## Rules

- **Level means the HSK 2.0 level of the tested word or structure.** A level-4 vocab item tests an HSK 4 word. A level-4 listening, reading or grammar item uses HSK ≤4 vocabulary, and its key word or structure is HSK 4. Level 5 tests HSK 5 words and structures.
- **Stay on topic**: every item should come from the track's theme (see CONTENT_SPEC.md). The point is to tell how good the learner is *in this domain*.
- **Exactly one correct answer.** This matters most in cloze items: the three distractors must be clearly wrong in that sentence, through grammar, collocation or meaning, not merely less natural. Avoid pairs like 完/好 or 了/过 when both would fit.
- Distractors must be plausible: same part of speech, same topic, similar length. For `reverse`, use real words, ideally sharing a character or a sound with the answer. For `listen`, use meanings that differ in a key detail (time, place, negation, who did what).
- Vary the correct position (`answer`) evenly across 0–3.
- No duplicate tested words within a track's file.
- Pinyin (`py` on `meaning` items only): tone marks, dictionary form, syllables joined, neutral tones unmarked.
- English options: short, at most about 8 words, no trailing period.
- Listening sentences should be 6–20 characters at levels 2–3 and 10–30 at levels 4–5, natural spoken Chinese.
