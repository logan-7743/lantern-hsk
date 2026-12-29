import { sql, ensureSchema } from './_lib.js'
import { OWNER } from './_session.js'

// AI spending caps, per calendar month (UTC), in US dollars. Every AI call is priced from its token counts and
// added to the caller's row in ai_usage; a call that could go
// past a cap is refused. The most a call could cost is set aside before it runs and corrected afterwards, so many calls
// at once cannot slip past a cap together.
//   AI_CAP_USER   each account                              default $2
//   AI_CAP_NEW    an account in its first 24 hours          default $0.25 (so a batch of throwaway accounts cannot
//                 use up the shared budget in one go)
//   AI_CAP_ALL    all accounts together, owner not counted  default $10
//   AI_CAP_OWNER  the owner's own allowance                 default $10
const num = (v, d) => (Number.isFinite(+v) && v !== undefined && v !== '' ? +v : d)
export const CAPS = () => ({ user: num(process.env.AI_CAP_USER, 2), fresh: num(process.env.AI_CAP_NEW, 0.25), all: num(process.env.AI_CAP_ALL, 10), owner: num(process.env.AI_CAP_OWNER, 10) })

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
  await Promise.all([ensure(), ensureSchema()])
  const [r] = await sql`select
    coalesce((select created_at > now() - interval '24 hours' from users where id = ${uid}), false) as fresh,
    coalesce(sum(micro) filter (where user_id = ${uid}), 0) as mine,
    coalesce(sum(micro) filter (where user_id <> ${OWNER}), 0) as others
    from ai_usage where month = ${month()}`
  const caps = CAPS()
  const firstDay = uid !== OWNER && r.fresh && caps.fresh < caps.user
  return { used: usd(r.mine), firstDay, cap: uid === OWNER ? caps.owner : firstDay ? caps.fresh : caps.user, others: usd(r.others), capAll: caps.all }
}

const add = (uid, m, micro, calls) => sql`insert into ai_usage (user_id, month, micro, calls) values (${uid}, ${m}, ${micro}, ${calls})
  on conflict (user_id, month) do update set micro = greatest(0, ai_usage.micro + ${micro}), calls = greatest(0, ai_usage.calls + ${calls})`

// Set aside the most this call could cost: `chars` of prompt (a Chinese character can be more than one token, plus the
// schema) and `maxOut` output tokens. Returns { hold } to pass to settle(), or { over: message } when a cap is in the way.
export async function reserve(uid, model, chars, maxOut) {
  const [pin, pout] = price(model)
  const hold = { uid, model, month: month(), micro: Math.ceil((chars * 1.5 + 2000) * pin + maxOut * pout) }
  await ensure()
  await add(uid, hold.month, hold.micro, 1)
  const s = await spent(uid)
  const over = s.used > s.cap && s.firstDay ? `New accounts get $${s.cap.toFixed(2)} of AI on their first day, and you have used it. You get the full monthly allowance ($${CAPS().user.toFixed(2)}) 24 hours after signing up. Everything that doesn't need the AI still works.`
    : s.used > s.cap ? `You have used this month's AI allowance ($${s.cap.toFixed(2)}). It resets on the 1st. Everything that doesn't need the AI still works.`
    : uid !== OWNER && s.others > s.capAll ? 'Lantern has reached its AI budget for this month, so AI grading is paused until the 1st. Everything else still works.'
      : null
  if (!over) return { hold }
  await add(uid, hold.month, -hold.micro, -1)
  return { over }
}

// Replace what was set aside with what the call cost. usage: { inputTokens, outputTokens } from the AI SDK.
export async function settle(hold, usage) {
  const [pin, pout] = price(hold.model)
  // No token counts back from the provider: charge a typical call (2,000 in, 400 out) so nothing is free.
  const tin = usage?.inputTokens ?? 2000, tout = usage?.outputTokens ?? Math.max(400, (usage?.totalTokens ?? 0) - tin)
  const micro = Math.max(1, Math.ceil(tin * pin + tout * pout)) // $/M tokens × tokens = millionths of a dollar
  try { await add(hold.uid, hold.month, micro - hold.micro, 0) } catch (e) { console.error('ai usage not corrected', e?.message) }
}

const busy = e => e?.statusCode === 429 || /rate limit/i.test(String(e?.message))
// A failed call: free if the provider turned it away, otherwise charged (an answer that came back malformed still cost money).
export async function settleFailed(hold, e) {
  if (!busy(e)) return settle(hold, e?.usage)
  try { await add(hold.uid, hold.month, -hold.micro, -1) } catch (x) { console.error('ai usage not corrected', x?.message) }
}

// A deleted account's spending still counts toward the shared total, without saying whose it was.
export async function forgetUsage(uid) {
  await ensure()
  await sql`with gone as (delete from ai_usage where user_id = ${uid} returning month, micro, calls)
    insert into ai_usage (user_id, month, micro, calls) select 'deleted', month, micro, calls from gone
    on conflict (user_id, month) do update set micro = ai_usage.micro + excluded.micro, calls = ai_usage.calls + excluded.calls`
}
