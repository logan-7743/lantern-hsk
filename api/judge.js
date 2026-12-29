import { generateText, Output, jsonSchema } from 'ai'
import { authorized, crossSite, json, readBody } from './_lib.js'
import { limit } from './_ratelimit.js'
import { reserve, settle, settleFailed } from './_budget.js'

// AI judge for free-form answers ("write this sentence in Chinese"): when an answer doesn't match the stored one,
// decide whether it's still correct, and explain either way. Runs through Vercel AI Gateway (OIDC auth on Vercel).
const MODEL = process.env.JUDGE_MODEL || 'google/gemini-2.5-flash' // on the gateway's free tier; Claude Haiku needs paid credit
const MAX_OUT = 4000 // output tokens, the model's own thinking included
const SYSTEM = 'You are a precise, encouraging Mandarin teacher grading a learner\'s translation. Judge what a native speaker in mainland China would accept, including natural colloquial phrasing. Accept valid alternatives (different word order, synonyms, dropped subjects, 会 vs 会议, adding 呢/吗 where natural). Reject wrong meaning, wrong tense/aspect (e.g. an unwanted 了), wrong collocations, and ungrammatical sentences. Simplified Chinese only.'

const schema = jsonSchema({
  type: 'object',
  additionalProperties: false,
  required: ['verdict', 'explanation', 'natural'],
  properties: {
    verdict: { type: 'string', enum: ['correct', 'wrong'], description: 'correct = a native speaker would accept it as a right answer with the same meaning (minor punctuation differences are fine); wrong = meaning differs, ungrammatical, wrong word, or unnatural enough that a teacher would mark it wrong' },
    explanation: { type: 'string', description: 'One or two short sentences in English for an HSK 4–5 learner. If wrong: name the specific problem(s) (e.g. "完成 is for tasks; meetings 结束"). If correct: say briefly why it works or how it differs in tone from the reference.' },
    natural: { type: 'string', description: 'The most natural way a native speaker would say it, in simplified Chinese (may equal the learner answer if it is already the most natural).' },
  },
})

export default async function handler(req, res) {
  const uid = await authorized(req)
  if (!uid) return json(res, 401, { error: 'Sign in required' })
  if (crossSite(req)) return json(res, 403, { error: 'Wrong site' })
  if (req.method !== 'POST') return json(res, 405, { error: 'POST' })
  // Cost guards: 120 checks per hour per account, then the monthly dollar caps (see _budget.js).
  if (!(await limit(req, res, [[`judge:u:${uid}`, 120, 3600]]))) return
  const { en, target, answer } = await readBody(req).catch(() => ({}))
  if (![en, target, answer].every(x => typeof x === 'string' && x.trim()) || en.length > 500 || target.length > 300 || answer.length > 200) return json(res, 400, { error: 'en, target, answer required' })
  const prompt = `English prompt: ${en}\nReference answer: ${target}\nLearner answer: ${answer.trim()}`
  const { hold, over } = await reserve(uid, MODEL, SYSTEM.length + prompt.length, MAX_OUT)
  if (over) return json(res, 402, { error: 'ai-cap', message: over })
  try {
    const { output, usage } = await generateText({
      model: MODEL,
      maxRetries: 1,
      maxOutputTokens: MAX_OUT,
      output: Output.object({ schema }),
      temperature: 0,
      system: SYSTEM,
      prompt,
    })
    await settle(hold, usage)
    return json(res, 200, output)
  } catch (e) {
    await settleFailed(hold, e)
    console.error('judge failed', e?.message)
    return json(res, 502, { error: 'Judge unavailable' })
  }
}
