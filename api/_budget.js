import { sql } from './_lib.js'
import { OWNER } from './_session.js'

// AI spending caps, per calendar month (UTC), in US dollars. Every AI call is priced from its token counts and
// added to the caller's row in ai_usage; a call is refused once a cap is reached.
//   AI_CAP_USER   each account                              default $2
//   AI_CAP_ALL    all accounts together, owner not counted  default $10
//   AI_CAP_OWNER  the owner's own allowance                 default $10
const num = (v, d) => (Number.isFinite(+v) && v !== undefined && v !== '' ? +v : d)
export const CAPS = () => ({ user: num(process.env.AI_CAP_USER, 2), all: num(process.env.AI_CAP_ALL, 10), owner: num(process.env.AI_CAP_OWNER, 10) })

// List prices in dollars per million tokens [input, output]. AI_PRICE="in,out" overrides for a model not listed.
// An unknown model is priced high on purpose, so a forgotten entry stops spending early instead of late.
const PRICES = {
  'google/gemini-2.5-flash': [0.3, 2.5],
  'google/gemini-2.5-flash-lite': [0.1, 0.4],
}
function price(model) {
  const o = (process.env.AI_PRICE || '').split(',').map(Number)
  if (o.length === 2 && o.every(x => x >= 0 && Number.isFinite(x))) return o
  return PRICES[model] || [3, 15]
}

let ready
const ensure = () => (ready ||= sql`create table if not exists ai_usage (
  user_id text not null, month text not null, micro bigint not null default 0, calls integer not null default 0,
  primary key (user_id, month))`)
const month = () => new Date().toISOString().slice(0, 7)
const usd = micro => Number(micro) / 1e6

// What this account and everyone else have spent this month.
export async function spent(uid) {
  await ensure()
  const [r] = await sql`select
    coalesce(sum(micro) filter (where user_id = ${uid}), 0) as mine,
    coalesce(sum(micro) filter (where user_id <> ${OWNER}), 0) as others
    from ai_usage where month = ${month()}`
  const caps = CAPS()
  return { used: usd(r.mine), cap: uid === OWNER ? caps.owner : caps.user, others: usd(r.others), capAll: caps.all }
}

// null when the call may go ahead, otherwise the message to show the learner.
export async function overBudget(uid) {
  const s = await spent(uid)
  if (s.used >= s.cap) return `You have used this month's AI allowance ($${s.cap.toFixed(2)}). It resets on the 1st. Everything that doesn't need the AI still works.`
  if (uid !== OWNER && s.others >= s.capAll) return 'Lantern has reached its AI budget for this month, so AI grading is paused until the 1st. Everything else still works.'
  return null
}

// Add one finished call to the account's month. usage: { inputTokens, outputTokens } from the AI SDK.
export async function charge(uid, model, usage) {
  const [pin, pout] = price(model)
  // No token counts back from the provider: charge a typical call (2,000 in, 400 out) so nothing is free.
  const tin = usage?.inputTokens ?? 2000, tout = usage?.outputTokens ?? Math.max(400, (usage?.totalTokens ?? 0) - tin)
  const micro = Math.max(1, Math.ceil(tin * pin + tout * pout)) // $/M tokens × tokens = millionths of a dollar
  try {
    await ensure()
    await sql`insert into ai_usage (user_id, month, micro, calls) values (${uid}, ${month()}, ${micro}, 1)
      on conflict (user_id, month) do update set micro = ai_usage.micro + excluded.micro, calls = ai_usage.calls + 1`
  } catch (e) { console.error('ai usage not recorded', e?.message) }
  return micro
}
