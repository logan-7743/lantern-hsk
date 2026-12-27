// Speech recognition (Chrome / Edge / Safari). Returns null if unsupported.
const Recognition = typeof window !== 'undefined' && (window.SpeechRecognition || window.webkitSpeechRecognition)
export const canRecognize = !!Recognition

export function recognize({ onResult, onError, onEnd }) {
  if (!Recognition) return null
  const r = new Recognition()
  r.lang = 'zh-CN'
  r.interimResults = false
  r.maxAlternatives = 5
  r.onresult = e => onResult([...e.results[0]].map(a => a.transcript))
  r.onerror = e => onError?.(e.error)
  r.onend = () => onEnd?.()
  r.start()
  return r
}

const clean = s => s.replace(/[\s，。！？、,.!?；：“”"']/g, '')

// Longest-common-subsequence similarity of characters, 0..1 relative to target.
export function similarity(heard, target) {
  const a = clean(heard), b = clean(target)
  if (!b.length) return 0
  const dp = Array.from({ length: a.length + 1 }, () => new Array(b.length + 1).fill(0))
  for (let i = 1; i <= a.length; i++)
    for (let j = 1; j <= b.length; j++)
      dp[i][j] = a[i - 1] === b[j - 1] ? dp[i - 1][j - 1] + 1 : Math.max(dp[i - 1][j], dp[i][j - 1])
  return dp[a.length][b.length] / b.length
}
export const normalizeZh = clean
