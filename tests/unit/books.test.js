import { describe, expect, test } from 'vitest'
import { BOOKS, CHAPTER_BY_ID } from '../../src/data/books/index'
import { SPEAKERS } from '../../src/data/index'
import { buildStoryDictation } from '../../src/lib/exercises'
import { AZURE_VOICES, storyVoiceRoles } from '../../src/lib/voices'

describe('books', () => {
  const chapters = BOOKS.flatMap(b => b.chapters)
  test('chapters are numbered in order and lead to the next one', () => {
    expect(new Set(chapters.map(c => c.id)).size).toBe(chapters.length)
    for (const b of BOOKS) b.chapters.forEach((c, i) => { expect(c.n, c.id).toBe(i + 1); expect(c.next, c.id).toBe(b.chapters[i + 1]?.id || null) })
  })
  test('every line has Chinese, pinyin and English, from a speaker with a name and a voice', () => {
    for (const c of chapters) {
      const roles = storyVoiceRoles(c)
      for (const it of c.items.filter(i => !i.q)) {
        expect(it.zh && it.py && it.en, `${c.id} ${it.zh}`).toBeTruthy()
        expect([...it.zh].length, `${c.id} ${it.zh}`).toBeLessThanOrEqual(48)
        expect(SPEAKERS[it.s], `${c.id} ${it.s}`).toBeTruthy()
        expect(AZURE_VOICES[roles[it.s]], `${c.id} ${it.s}`).toBeTruthy()
      }
    }
  })
  test('questions have one right answer, in English and Chinese, and never open a chapter', () => {
    for (const c of chapters) {
      const qs = c.items.filter(i => i.q)
      expect(qs.length, c.id).toBeGreaterThanOrEqual(3)
      expect(c.items[0].q, c.id).toBeFalsy()
      for (const q of qs) { expect(q.options[q.answer], q.q).toBeTruthy(); expect(q.oz, q.q).toHaveLength(q.options.length); expect(q.qz, q.q).toBeTruthy() }
    }
  })
  test('the words listed for a chapter are in it, and it can be dictated', () => {
    for (const c of chapters) {
      const text = c.items.map(i => i.zh || '').join('')
      for (const [h] of c.words) expect(text.includes(h), `${c.id} ${h}`).toBe(true)
      expect(buildStoryDictation(c, storyVoiceRoles(c)).length, c.id).toBeGreaterThan(20)
    }
  })
  test('a video belongs to a chapter that exists', () => {
    for (const c of chapters) for (const v of c.videos) { expect(CHAPTER_BY_ID[v.chapter], v.id).toBeTruthy(); expect(v.youtubeId || v.bvid, v.id).toBeTruthy() }
  })
})
