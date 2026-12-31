// Lantern service worker: the app opens offline, and studio audio is kept once played.
const SHELL = 'lantern-shell-v2'
const MEDIA = 'lantern-audio-v2'

self.addEventListener('install', e => {
  e.waitUntil(caches.open(SHELL).then(c => c.addAll(['/', '/manifest.webmanifest', '/icons/icon-192.png'])))
  self.skipWaiting()
})
self.addEventListener('activate', e => {
  e.waitUntil(caches.keys().then(keys => Promise.all(keys.filter(k => ![SHELL, MEDIA].includes(k)).map(k => caches.delete(k)))))
  self.clients.claim()
})

// A redirected answer is the sign-in page standing in for the real file: never keep it.
const keep = res => res.status === 200 && !res.redirected

const cacheFirst = async (req, name) => {
  const hit = await caches.match(req)
  if (hit) return hit
  const res = await fetch(req)
  if (keep(res)) (await caches.open(name)).put(req, res.clone())
  return res
}
const networkFirst = async (req, fallback) => {
  try {
    const res = await fetch(req)
    if (keep(res) && (!fallback || new URL(req.url).pathname === fallback)) (await caches.open(SHELL)).put(fallback || req, res.clone())
    return res
  } catch {
    return (await caches.match(fallback || req)) || Response.error()
  }
}

self.addEventListener('fetch', e => {
  const req = e.request
  const url = new URL(req.url)
  if (req.method !== 'GET' || url.origin !== location.origin || url.pathname.startsWith('/api/')) return
  if (req.mode === 'navigate') return e.respondWith(networkFirst(req, '/'))
  if (url.pathname.startsWith('/assets/')) return e.respondWith(cacheFirst(req, SHELL)) // hashed, never change
  if (url.pathname.startsWith('/dict/') || /^\/strokes\/.*\.json$/.test(url.pathname)) return e.respondWith(cacheFirst(req, MEDIA)) // these never change
  if (url.pathname.startsWith('/audio/') && url.pathname.endsWith('.mp3')) return e.respondWith(cacheFirst(req, MEDIA))
  if (url.pathname.endsWith('.mp4')) return // videos stream in pieces and are far too large to keep
  e.respondWith(networkFirst(req))
})
