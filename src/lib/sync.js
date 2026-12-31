import { mergeState } from './merge'
import { STORE_KEY } from './store'

// Cloud sync with the /api/state function (Neon Postgres). On the hosted site the sign-in cookie authorizes it;
// localhost dev can use the bearer sync key instead (Settings → Cloud sync, or open …/#k=<key> once).
const KEY = 'lantern-sync-key'
const BASE = 'lantern-sync-base'
const AT = 'lantern-sync-at'
const USER = 'lantern-user' // the account this browser's local copy belongs to

export function captureKeyFromUrl() {
  if (hosted()) return // the hosted site uses the sign-in cookie; a link must not be able to change how it syncs
  const m = location.hash.match(/[#&]k=([^&]+)/)
  if (!m) return
  localStorage.setItem(KEY, decodeURIComponent(m[1]))
  localStorage.removeItem(BASE) // a newly linked device adopts the cloud's copy as its starting point
  history.replaceState(null, '', location.pathname + location.search)
}
export const syncKey = () => localStorage.getItem(KEY)
// A short name for this browser, so answers given here are never counted twice when devices merge (lib/answers.js).
const DEVICE = 'lantern-device'
let device = null
export function deviceId() {
  if (device) return device
  device = localStorage.getItem(DEVICE)
  if (!device) { device = Math.random().toString(36).slice(2, 8).padEnd(6, '0'); localStorage.setItem(DEVICE, device) }
  return device
}
export const hosted = () => !/^(localhost|127\.0\.0\.1|\[::1\])$/.test(location.hostname)
export const syncEnabled = () => hosted() || Boolean(syncKey())
export async function signOut() {
  await fetch('/api/login', { method: 'DELETE' }).catch(() => {})
  location.href = '/login.html'
}
export const askSignOut = () => { if (window.confirm('Sign out on this device? Your progress is saved in the cloud.')) signOut() }
// Ends every session of this account. Other devices go to the sign-in page the next time they sync.
export async function askSignOutEverywhere() {
  if (!window.confirm('Sign out on every device, including this one? Your progress is saved in the cloud.')) return
  const res = await fetch('/api/login', { method: 'POST', headers: { 'content-type': 'application/json' }, body: JSON.stringify({ action: 'signout-all' }) }).catch(() => null)
  if (res?.ok || res?.status === 401) location.href = '/login.html'
  else window.alert('That did not work, so your devices are still signed in. Check your connection and try again.')
}
// { user, email, owner, signup } for the signed-in account, or null when offline.
export const whoAmI = () => fetch('/api/login').then(r => (r.ok ? r.json() : null)).catch(() => null)
// Deletes the account and its cloud progress, then this browser's copy. Returns an error message, or nothing on success.
export async function deleteAccount(typed, byEmail) {
  let res
  try { res = await fetch('/api/login', { method: 'POST', headers: { 'content-type': 'application/json' }, body: JSON.stringify({ action: 'delete', ...(byEmail ? { confirm: typed } : { password: typed }) }) }) }
  catch { return 'No connection. Try again when you are online.' }
  if (!res.ok) return (await res.json().catch(() => ({}))).error || 'Something went wrong.'
  forgetLocal()
  location.href = '/login.html'
}
// Drop this browser's copy of someone's progress (their cloud copy is untouched).
function forgetLocal() {
  for (const k of [STORE_KEY, BASE, AT, USER, DEVICE]) localStorage.removeItem(k)
  for (const k of Object.keys(localStorage)) if (k.startsWith('zp-')) localStorage.removeItem(k) // the game's saves (public/game)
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
      body: JSON.stringify({ data: sent, base, user: localStorage.getItem(USER) || undefined }),
    })
  } catch { return { status: 'offline' } }
  if (res.status === 401) {
    if (hosted() && !key) location.href = '/login.html' // session expired: sign in again (local progress is kept)
    return { status: 'badkey' }
  }
  if (res.status === 409) {
    // A different account is signed in than the one this browser's progress belongs to (a shared computer, or a
    // first sign-in here). Nothing was merged: start from that account's own cloud copy.
    const body = await res.json().catch(() => ({}))
    if (body.error === 'other-user' && body.user) {
      forgetLocal()
      localStorage.setItem(USER, body.user)
      location.reload()
      return new Promise(() => {}) // the page is reloading: nothing may be saved over the cleared copy
    }
    return { status: 'error' }
  }
  if (!res.ok) return { status: 'error' }
  const { data, user } = await res.json()
  if (user) localStorage.setItem(USER, user)
  localStorage.setItem(BASE, JSON.stringify(baseOf(data)))
  localStorage.setItem(AT, String(Date.now()))
  // Anything done on this device while the request was in flight is laid back on top of the cloud copy.
  return { status: 'ok', reconcile: current => (current === sent ? data : mergeState(data, current, baseOf(sent))) }
}
