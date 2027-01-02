// Screens that load on demand. Every release renames these files, so a tab left open across a release asks for one that
// is gone. Reloading the page picks up the new version, so do that once instead of showing an error.
const KEY = 'lantern-reloaded-at'
const AGAIN = 60_000 // a second failure this soon is not an old tab: show the error rather than reload forever

export function shouldReload(storage, now, online = true) {
  if (!online) return false
  try {
    if (now - (+storage.getItem(KEY) || 0) < AGAIN) return false
    storage.setItem(KEY, String(now))
    return true
  } catch { return false } // without storage there is no way to stop after one
}

export const loadScreen = get => get().catch(error => {
  let storage
  try { storage = sessionStorage } catch { /* blocked */ }
  if (!shouldReload(storage, Date.now(), navigator.onLine)) throw error
  location.reload()
  return new Promise(() => {}) // keep the loading screen up until the page goes
})
