// Voice casting for studio audio. Shared by the app (Stories.jsx) and scripts/gen-audio.mjs, so keep it import-free.

const MATURE_F = new Set(['妈妈', '张阿姨', '奶奶', '老奶奶'])
const OLDER_M = new Set(['张叔叔', '李叔叔', '王师傅', '王校长', '陈总', '爸爸'])
const FEMALE = new Set(['小林', '售货员', '王静', '张姐', '林雪', '安娜', '陈老师', '朵朵', '周老师'])
const MALE = new Set(['小王', '王老板', '大伟', '马克', '司机', '警察', '小李', '王经理', '阿明', '李明', '路人', '小天'])
const ANNOUNCER = new Set(['广播'])

// Roles -> Azure voices. Young pools rotate so speakers in one story sound different.
export const AZURE_VOICES = {
  default: 'zh-CN-XiaoxiaoNeural',
  f1: 'zh-CN-XiaoxiaoNeural', f2: 'zh-CN-XiaoyiNeural', f3: 'zh-CN-XiaochenNeural', f4: 'zh-CN-XiaomoNeural', f5: 'zh-CN-XiaohanNeural',
  m1: 'zh-CN-YunxiNeural', m2: 'zh-CN-YunjianNeural', m3: 'zh-CN-YunyangNeural',
  fmature: 'zh-CN-XiaoxuanNeural', molder: 'zh-CN-YunzeNeural', announcer: 'zh-CN-YunyangNeural',
}
// Sentences and listening items rotate through every voice for ear training (words stay on the default voice).
export const ROTATION = [
  'zh-CN-XiaoxiaoNeural', 'zh-CN-YunxiNeural', 'zh-CN-XiaoyiNeural', 'zh-CN-YunjianNeural', 'zh-CN-XiaochenNeural',
  'zh-CN-YunyangNeural', 'zh-CN-XiaomoNeural', 'zh-CN-YunzeNeural', 'zh-CN-XiaohanNeural', 'zh-CN-XiaoxuanNeural',
]

export function storyVoiceRoles(story) {
  const roles = {}
  let f = 0, m = 0
  for (const it of story.items) {
    const s = it.s
    if (!s || roles[s]) continue
    if (story.voices?.[s]) { roles[s] = story.voices[s]; continue } // a book casts its own characters
    if (ANNOUNCER.has(s)) roles[s] = 'announcer'
    else if (MATURE_F.has(s)) roles[s] = 'fmature'
    else if (OLDER_M.has(s)) roles[s] = 'molder'
    else if (MALE.has(s)) roles[s] = `m${(m++ % 3) + 1}`
    else if (FEMALE.has(s)) roles[s] = `f${(f++ % 5) + 1}`
    else roles[s] = f <= m ? `f${(f++ % 5) + 1}` : `m${(m++ % 3) + 1}` // unknown: balance the cast
  }
  return roles
}
