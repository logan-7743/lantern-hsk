// The ladder, in order. A new opponent is one file here plus its drawings and voices.
import pang from './pang.js'
import shou from './shou.js'
export const LEVELS = [pang, shou]
export const linesOf = l => l.taunts.flatMap(t => [t.safe, t.savage])
export const ALL = LEVELS.flatMap(linesOf)
// 瘦哥 takes these down in every fight.
export const NOTES = {
  miss: ['记下来：他说的不是中文。', 'Write it down: whatever that was, it wasn’t Chinese.'],
  slow: ['记下来：他没词了。', 'Write it down: he’s got nothing.'],
}
