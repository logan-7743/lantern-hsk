// Custom flashcard decks: parse "front | back | note" lines (or tab-separated Anki exports).
// A card's id is a hash of its front, so editing the back keeps its review schedule.
export const hashId = s => { let h = 2166136261; for (const c of s) h = Math.imul(h ^ c.codePointAt(0), 16777619); return (h >>> 0).toString(36) }

export function parseCards(text) {
  const seen = new Set()
  return text.split('\n').map(l => l.trim()).filter(l => l && !l.startsWith('#')).map(l => {
    const parts = (l.includes('\t') ? l.split('\t') : l.split('|')).map(x => x.trim())
    if (!parts[0] || !parts[1]) return null
    const id = hashId(parts[0])
    if (seen.has(id)) return null
    seen.add(id)
    return { id, front: parts[0], back: parts[1], note: parts[2] || undefined }
  }).filter(Boolean)
}
export const cardsToText = cards => cards.map(c => [c.front, c.back, c.note].filter(Boolean).join(' | ')).join('\n')
