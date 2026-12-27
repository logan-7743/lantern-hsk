// Generate the same sample lines in several Azure Mandarin voices, for choosing a voice (public/voices.html).
import { existsSync, writeFileSync } from 'node:fs'
if (existsSync('.env.local')) process.loadEnvFile('.env.local')
const VOICES = [
  ['zh-CN-XiaoxiaoNeural', 'Xiaoxiao', 'F', 'warm, general purpose'],
  ['zh-CN-XiaoyiNeural', 'Xiaoyi', 'F', 'lively, younger'],
  ['zh-CN-XiaochenNeural', 'Xiaochen', 'F', 'casual, conversational'],
  ['zh-CN-XiaohanNeural', 'Xiaohan', 'F', 'calm'],
  ['zh-CN-XiaomoNeural', 'Xiaomo', 'F', 'clear, expressive'],
  ['zh-CN-XiaoxuanNeural', 'Xiaoxuan', 'F', 'mature'],
  ['zh-CN-YunxiNeural', 'Yunxi', 'M', 'young, natural'],
  ['zh-CN-YunjianNeural', 'Yunjian', 'M', 'deep, energetic'],
  ['zh-CN-YunyangNeural', 'Yunyang', 'M', 'news-anchor, very standard'],
  ['zh-CN-YunzeNeural', 'Yunze', 'M', 'older, steady'],
]
const LINES = [
  ['word', '新鲜'],
  ['sentence', '我每天晚上洗澡。'],
  ['dialogue', '你好！我是新来的邻居，我姓张。请问，附近有超市吗？'],
]
const esc = s => s.replace(/&/g, '&amp;').replace(/</g, '&lt;')
const out = []
for (const [id, name, g, desc] of VOICES) {
  const row = { id, name, g, desc, clips: {} }
  for (const [k, text] of LINES) {
    const file = `public/audition/${name}-${k}.mp3`
    if (!existsSync(file)) {
      const res = await fetch(`https://${process.env.AZURE_SPEECH_REGION}.tts.speech.microsoft.com/cognitiveservices/v1`, {
        method: 'POST',
        headers: { 'Ocp-Apim-Subscription-Key': process.env.AZURE_SPEECH_KEY, 'Content-Type': 'application/ssml+xml', 'X-Microsoft-OutputFormat': 'audio-24khz-48kbitrate-mono-mp3', 'User-Agent': 'lantern-audio' },
        body: `<speak version="1.0" xml:lang="zh-CN"><voice name="${id}"><prosody rate="-8%">${esc(text)}</prosody></voice></speak>`,
      })
      if (!res.ok) { console.log(`✗ ${name} ${k}: ${res.status}`); await new Promise(r => setTimeout(r, 4000)); continue }
      writeFileSync(file, Buffer.from(await res.arrayBuffer()))
      await new Promise(r => setTimeout(r, 3500)) // stay under the free-tier rate limit
    }
    row.clips[k] = `/audition/${name}-${k}.mp3`
  }
  out.push(row)
  console.log(`✓ ${name}`)
}
writeFileSync('public/audition/voices.json', JSON.stringify({ lines: LINES, voices: out }))
