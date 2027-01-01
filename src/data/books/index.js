// Books: long stories in chapters (Stories page). A chapter is shaped like a story, so the story player, dictation and
// word look-up all work on it; progress is kept per chapter in state.stories. Add a book by importing it here.
import xiyouji from './xiyouji'
import xiyoujiVideos from './xiyouji-videos'

const COLORS = { xiyouji: '#c8442c' }
const make = (b, videos = []) => {
  const book = { id: b.id, track: b.track || 'culture', zh: b.zh, title: b.title, sub: b.sub, blurb: b.blurb, level: b.level, color: COLORS[b.id] || '#5b5bd6', speakers: b.speakers }
  book.chapters = b.chapters.map((c, i) => ({
    ...c, book: b.id, bookZh: b.zh, bookTitle: b.title, track: book.track, level: b.level, voices: b.voices, color: book.color,
    next: b.chapters[i + 1]?.id || null,
    videos: videos.filter(v => v.chapter === c.id || v.also?.includes(c.id)),
  }))
  return book
}
export const BOOKS = [make(xiyouji, xiyoujiVideos)]
export const CHAPTER_BY_ID = Object.fromEntries(BOOKS.flatMap(b => b.chapters).map(c => [c.id, c]))
export const BOOK_SPEAKERS = Object.assign({}, ...BOOKS.map(b => b.speakers))
