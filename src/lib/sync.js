import { mergeState } from './merge'

// Cloud sync with the /api/state function (Neon Postgres). On the hosted site the sign-in cookie authorizes it;
// localhost dev can use the bearer sync key instead (Settings → Cloud sync, or open …/#k=<key> once).
const KEY = 'lantern-sync-key'
const BASE = 'lantern-sync-base'
const AT = 'lantern-sync-at'

export function captureKeyFromUrl() {
  const m = location.hash.match(/[#&]k=([^&]+)/)
  if (!m) return
  localStorage.setItem(KEY, decodeURIComponent(m[1]))
  localStorage.removeItem(BASE) // a newly linked device adopts the cloud's copy as its starting point
  history.replaceState(null, '', location.pathname + location.search)
}
export const syncKey = () => localStorage.getItem(KEY)
export const hosted = () => !/^(localhost|127\.0\.0\.1|\[::1\])$/.test(location.hostname)
export const syncEnabled = () => hosted() || Boolean(syncKey())
export async function signOut() {
  await fetch('/api/login', { method: 'DELETE' }).catch(() => {})
  location.href = '/login.html'
}
export function setSyncKey(k) {
  if (k) localStorage.setItem(KEY, k.trim()); else localStorage.removeItem(KEY)
  localStorage.removeItem(BASE)
}
export const lastSyncedAt = () => +localStorage.getItem(AT) || 0

const baseOf = s => (s ? { xp: s.xp ?? 0, dailyXp: s.dailyXp ?? {} } : null)
const readBase = () => { try { return JSON.parse(localStorage.getItem(BASE)) } catch { return null } }

// Sends this device's state, gets back the merged cloud state.
// Returns { status: 'ok' | 'off' | 'offline' | 'badkey' | 'error', reconcile?(current) => next }.
export async function pushPull(sent) {
  if (!syncEnabled()) return { status: 'off' }
  const key = syncKey()
  const base = readBase()
  let res
  try {
    res = await fetch('/api/state', {
      method: 'POST',
      headers: { 'content-type': 'application/json', ...(key ? { authorization: `Bearer ${key}` } : {}) },
      body: JSON.stringify({ data: sent, base }),
    })
  } catch { return { status: 'offline' } }
  if (res.status === 401) {
    if (hosted() && !key) location.href = '/login.html' // session expired: sign in again (local progress is kept)
    return { status: 'badkey' }
  }
  if (!res.ok) return { status: 'error' }
  const { data } = await res.json()
  localStorage.setItem(BASE, JSON.stringify(baseOf(data)))
  localStorage.setItem(AT, String(Date.now()))
  // Anything done on this device while the request was in flight is laid back on top of the cloud copy.
  return { status: 'ok', reconcile: current => (current === sent ? data : mergeState(data, current, baseOf(sent))) }
}
