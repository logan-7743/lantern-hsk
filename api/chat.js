import { generateText, Output, jsonSchema } from 'ai'
import { authorized, crossSite, json, milestone, readBody } from './_lib.js'
import { limit } from './_ratelimit.js'
import { reserve, settle, settleFailed } from './_budget.js'

// Texting simulator: the model plays the other person in a situation (boss on WeChat, a courier by text, a client
// by email…), then grades the learner's side of the conversation. Four actions on one endpoint:
//   reply    -> the other person's next message            { reply, en, done }
//   hint     -> a nudge for the learner's next message     { zh, en, tip }
//   grade    -> the report card                            { overall, scores, goals, corrections, highlights, summary }
//   scenario -> invent a new situation                     { title, who, role, me, brief, goals, opener, … }
// Runs through Vercel AI Gateway like the judge (see judge.js for the model note).
const MODEL = process.env.CHAT_MODEL || process.env.JUDGE_MODEL || 'google/gemini-2.5-flash'
const MAX_OUT = { reply: 4000, hint: 4000, scenario: 4000, grade: 8000 } // output tokens, the model's own thinking included
const MAX_TALK = 12000 // characters of conversation sent to the model (the oldest messages drop off first)

const CHANNELS = {
  wechat: 'WeChat (微信). Messages are short, often split across a few lines, with natural particles (呀、啦、哈、嗯嗯) and the occasional emoji when the relationship allows it.',
  sms: 'a phone text message (短信). Short, practical, no chit-chat; strangers use 您好 and get to the point.',
  email: 'email (邮件). A full message each time: greeting line (e.g. 王经理，您好：), body in paragraphs, a closing (祝好 / 此致 敬礼 / 谢谢) and a signature.',
}
const REGISTERS = {
  formal: 'formal: 您, titles (王总、陈经理), complete polite sentences, no slang or emoji',
  polite: 'polite but warm: 您 or a respectful 你 depending on the person, courteous phrases (麻烦您、不好意思、谢谢), little or no slang',
  casual: 'casual: 你, relaxed spoken Chinese, particles and emoji are fine, stiff textbook phrasing would sound odd',
  intimate: 'intimate: affectionate and playful, short messages, pet names and soft particles are natural, formality would sound cold',
}

const str = (v, max) => (typeof v === 'string' ? v.trim().slice(0, max) : '')
function cleanScenario(raw) {
  const s = raw && typeof raw === 'object' ? raw : {}
  return {
    channel: Object.hasOwn(CHANNELS, s.channel) ? s.channel : 'wechat',
    register: Object.hasOwn(REGISTERS, s.register) ? s.register : 'polite',
    title: str(s.title, 80), who: str(s.who, 30), role: str(s.role, 160), me: str(s.me, 160),
    brief: str(s.brief, 600), subject: str(s.subject, 80), level: [2, 3, 4, 5, 6].includes(+s.level) ? +s.level : 4, short: s.short === true,
    goals: (Array.isArray(s.goals) ? s.goals : []).slice(0, 5).map(g => str(g, 160)).filter(Boolean),
    // A unit's texting step (src/data/unit-chats.js): the words just learned, which this conversation is there to use.
    words: (Array.isArray(s.words) ? s.words : []).slice(0, 8).map(w => str(w, 8)).filter(w => /^[\u3400-\u9fff]+$/.test(w)),
  }
}
const describe = s => [
  `Channel: ${CHANNELS[s.channel]}`,
  `The other person: ${s.who}, ${s.role}`,
  `The learner is: ${s.me}`,
  `Situation: ${s.brief}`,
  `The learner's goals:\n${s.goals.map((g, i) => `  ${i + 1}. ${g}`).join('\n')}`,
  `Register that fits this relationship: ${REGISTERS[s.register]}`,
  ...(s.words.length ? [`Words the learner has just studied and should get to use: ${s.words.join('、')}`] : []),
].join('\n')
const transcript = (s, messages) => messages.map(m => `${m.from === 'me' ? 'LEARNER' : s.who}: ${m.text}`).join('\n\n') || '(no messages yet)'

const obj = (properties, required = Object.keys(properties)) => jsonSchema({ type: 'object', additionalProperties: false, required, properties })
const score = what => ({
  type: 'object', additionalProperties: false, required: ['score', 'note'],
  properties: {
    score: { type: 'integer', minimum: 0, maximum: 100, description: `0–100 for ${what}` },
    note: { type: 'string', description: 'One or two short sentences in English, specific to what the learner actually wrote. Quote their Chinese where it helps.' },
  },
})

const SCHEMAS = {
  reply: obj({
    reply: { type: 'string', description: 'The next message from the other person, in simplified Chinese, exactly as they would send it on this channel.' },
    en: { type: 'string', description: 'A natural English translation of reply.' },
    done: { type: 'boolean', description: 'true when the conversation has reached a natural end (goals settled and goodbyes or a clear close), otherwise false.' },
  }),
  hint: obj({
    zh: { type: 'string', description: 'One example of what the learner could send next, in simplified Chinese, in the right register for this relationship and channel.' },
    en: { type: 'string', description: 'English translation of zh.' },
    tip: { type: 'string', description: 'One short English sentence on what to aim for next (which goal is still open, or a tone point).' },
  }),
  grade: obj({
    overall: { type: 'integer', minimum: 0, maximum: 100 },
    summary: { type: 'string', description: 'Two or three sentences in English: how the conversation went and the single most useful thing to work on.' },
    scores: {
      type: 'object', additionalProperties: false, required: ['task', 'vocab', 'grammar', 'register'],
      properties: {
        task: score('how well they handled the situation: goals reached, replies that answer what was asked, nothing awkward left hanging'),
        vocab: score('vocabulary: range, precision and collocations for their level; penalise wrong words, not simple ones'),
        grammar: score('grammar: word order, particles (了/过/着), measure words, 把/被, complements, connectors'),
        register: score('register: did the tone fit this person and this channel (您 vs 你, titles, greetings and closings, emoji and particles, email conventions)'),
      },
    },
    goals: { type: 'array', items: { type: 'object', additionalProperties: false, required: ['goal', 'met'], properties: { goal: { type: 'string' }, met: { type: 'boolean' } } }, description: 'Each of the learner\'s goals, in the order given, with whether the conversation achieved it.' },
    corrections: {
      type: 'array', maxItems: 6,
      items: { type: 'object', additionalProperties: false, required: ['yours', 'better', 'why'], properties: {
        yours: { type: 'string', description: 'The learner\'s phrase or sentence, quoted exactly.' },
        better: { type: 'string', description: 'How a native speaker would put it in this situation, in simplified Chinese.' },
        why: { type: 'string', description: 'One short English sentence: the grammar, word-choice or tone reason.' },
      } },
      description: 'The most valuable fixes, most important first. Include register slips (too stiff, too casual). Empty if nothing needs fixing.',
    },
    highlights: { type: 'array', maxItems: 3, items: { type: 'string' }, description: 'Things the learner did well, each naming the Chinese they used.' },
  }),
  scenario: obj({
    title: { type: 'string', description: 'Short English title, e.g. "Asking the landlord to fix the heater".' },
    who: { type: 'string', description: 'The other person\'s Chinese name or form of address, e.g. 王总, 小雨, 快递员.' },
    role: { type: 'string', description: 'English: who they are to the learner, e.g. "your department manager".' },
    me: { type: 'string', description: 'English: who the learner is in this situation.' },
    brief: { type: 'string', description: 'English, 2–3 sentences: what is going on and what the learner needs.' },
    goals: { type: 'array', minItems: 3, maxItems: 3, items: { type: 'string' }, description: 'Three concrete things the learner must get done in the conversation, in English.' },
    subject: { type: 'string', description: 'Email subject line in Chinese when the channel is email, otherwise an empty string.' },
    opener: { type: 'string', description: 'The other person\'s first message in simplified Chinese if they start the conversation, otherwise an empty string (the learner writes first).' },
    openerEn: { type: 'string', description: 'English translation of opener, or an empty string.' },
  }),
}

const SYSTEMS = {
  reply: s => `You are playing a real person in a Mandarin texting simulation for a learner at about HSK ${s.level}.

${describe(s)}

How to play it:
- Stay in character as ${s.who}. Write only what ${s.who} would send, in simplified Chinese, in the style of the channel.
${s.short ? `- This is the learner's very first conversation in the app. Be warm (as far as the character allows), keep every message to one or two short sentences, ask one simple question at a time that gives them an easy chance to reach their goals, and raise no complications.`
    : `- Be a real person with your own constraints, not a pushover: answer what was asked, ask what you would naturally ask, and at some point raise one small realistic complication (a time that doesn't work, a missing detail, a condition) so the learner has to negotiate.`}
- Never do the learner's job for them, never correct or comment on their Chinese, and never switch to English. If the learner types pinyin instead of characters, read it as the Chinese it spells and carry on normally. If a message is confusing or rude for this relationship, react the way this person really would (puzzled, a little cold).
- Use natural language a native speaker would use; keep it within reach of an HSK ${s.level} learner, with at most one or two harder words per message.
- ${s.channel === 'email' ? 'Email: one complete email per turn. Wrap things up within two or three exchanges.' : s.short ? 'Close the conversation naturally in your reply to the learner\'s third message at the latest: no new question, a short friendly goodbye, done = true.' : 'Keep each turn to one to three short messages\' worth of text. Aim to wrap up within about six to eight learner messages.'}
${s.words.length ? `- The learner has just studied the words listed above. Use them yourself where they fit naturally (two or three over the conversation, never forced), and ask things that give the learner a reason to use them.\n` : ''}- Set done to true only when the matter is settled and the conversation has closed naturally.`,
  hint: s => `You are a Mandarin tutor helping a learner (about HSK ${s.level}) who is stuck in a texting simulation.

${describe(s)}

Suggest one thing they could send next that moves toward a goal that is still open.${s.words.length ? ' Where it fits, build it around one of the studied words they have not used yet.' : ''} Match the register and the channel exactly. Keep it short enough that they still have to finish the conversation themselves.`,
  grade: s => `You are a precise, encouraging Mandarin teacher grading a learner (about HSK ${s.level}) on a texting simulation. Grade only the LEARNER's messages.

${describe(s)}

Grading:
- Judge against what a native speaker in mainland China would write in this exact situation, on this channel, to this person.
- task: were the goals actually achieved in the conversation, and did they respond sensibly to complications?
- vocab and grammar: be honest. A learner who writes correct but simple Chinese scores in the 70s–80s; errors that change meaning cost more than small slips.
- register: this matters as much as grammar, so check every learner message for it and put each slip in corrections. Flag 你 / 你好 to someone who needs 您 / 您好, missing titles or greetings, slang or emoji to a boss or client, stiff textbook phrasing to a friend or partner, and email without a proper opening and closing.
- Pinyin in place of characters is fine (they may have no Chinese keyboard): grade the Chinese it spells and give corrections in characters.
- ${s.short ? 'This was their first, deliberately short conversation (up to three messages). Do not mark it down for being short or simple; if they wrote in English, score low and say so kindly. Give at most three corrections.' : 'If the learner wrote very little, or wrote in English, score low and say so plainly.'}
${s.words.length ? `- The learner was asked to use the studied words listed above. In the vocab note, say which they used and whether each was used correctly. Do not lower a score for a word the conversation never called for.\n` : ''}- overall is your holistic mark, not an average.
Write all notes in English with the Chinese quoted. Simplified Chinese only.`,
  scenario: () => `You design role-play situations for a Mandarin texting simulator used by an adult learner at about HSK 4–5 who lives an ordinary modern life (work, friends, dating, travel, renting, deliveries, the gym, services, family).

Invent one fresh, specific, believable situation with a little friction in it (something to negotiate, decline, fix, apologise for or arrange). Avoid politics and anything unsafe. The other person is Chinese and writes only Chinese. Do not give the learner a name. Make the three goals concrete and checkable.`,
}

export default async function handler(req, res) {
  const uid = await authorized(req)
  if (!uid) return json(res, 401, { error: 'Sign in required' })
  if (crossSite(req)) return json(res, 403, { error: 'Wrong site' })
  if (req.method !== 'POST') return json(res, 405, { error: 'POST' })
  // Cost guards: a conversation is roughly ten calls. 240 per hour per account, then the monthly dollar caps (_budget.js).
  if (!(await limit(req, res, [[`chat:u:${uid}`, 240, 3600]]))) return
  const body = await readBody(req).catch(() => ({}))
  const action = body.action
  if (!Object.hasOwn(SCHEMAS, action)) return json(res, 400, { error: 'action must be reply, hint, grade or scenario' })
  const s = cleanScenario(body.scenario)
  const messages = (Array.isArray(body.messages) ? body.messages : []).slice(-40)
    .map(m => ({ from: m?.from === 'me' ? 'me' : 'them', text: str(m?.text, 1500) })).filter(m => m.text)
  while (messages.reduce((n, m) => n + m.text.length, 0) > MAX_TALK) messages.shift()
  if (action !== 'scenario' && (!s.who || !s.brief || !s.goals.length)) return json(res, 400, { error: 'scenario required' })
  if (action === 'grade' && !messages.some(m => m.from === 'me')) return json(res, 400, { error: 'nothing to grade yet' })

  const prompt = action === 'scenario'
    ? `Channel: ${CHANNELS[s.channel]}\nRegister: ${REGISTERS[s.register]}\n${str(body.avoid, 600) ? `Make it different from these, which the learner has already done: ${str(body.avoid, 600)}\n` : ''}Design the situation.`
    : `Conversation so far:\n\n${transcript(s, messages)}\n\n${
      action === 'reply' ? (messages.length ? `Write ${s.who}'s next message.` : `${s.who} starts the conversation. Write the first message.`)
        : action === 'hint' ? 'Suggest the learner\'s next message.'
          : 'Grade the learner.'}`
  const system = SYSTEMS[action](s)
  const { hold, over } = await reserve(uid, MODEL, system.length + prompt.length, MAX_OUT[action])
  if (over) return json(res, 402, { error: 'ai-cap', message: over })
  try {
    const { output, usage } = await generateText({
      model: MODEL,
      maxRetries: 1,
      maxOutputTokens: MAX_OUT[action],
      output: Output.object({ schema: SCHEMAS[action] }),
      temperature: action === 'grade' ? 0 : action === 'scenario' ? 1 : 0.7,
      system,
      prompt,
    })
    await settle(hold, usage)
    if (action === 'reply') await milestone(uid, 'message')
    if (action === 'grade') await milestone(uid, 'grade')
    return json(res, 200, output)
  } catch (e) {
    await settleFailed(hold, e)
    console.error('chat failed', action, e?.message)
    // The gateway's free tier allows only a few requests a minute per model. Tell the app to wait and try again
    // (it keeps showing "typing…" meanwhile) instead of failing the conversation.
    if (/rate limit/i.test(String(e?.message)) || e?.statusCode === 429) {
      res.setHeader('retry-after', '20')
      return json(res, 429, { error: 'Busy, retry shortly', retryAfter: 20 })
    }
    return json(res, 502, { error: 'The AI is unavailable right now' })
  }
}
