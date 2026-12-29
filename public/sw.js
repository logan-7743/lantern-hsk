// Lantern service worker: the app opens offline, and studio audio is kept once played.
const SHELL = 'lantern-shell-v1'
const MEDIA = 'lantern-audio-v1'

self.addEventListener('install', e => {
  e.waitUntil(caches.open(SHELL).then(c => c.addAll(['/', '/manifest.webmanifest', '/icons/icon-192.png'])))
  self.skipWaiting()
})
self.addEventListener('activate', e => {
  e.waitUntil(caches.keys().then(keys => Promise.all(keys.filter(k => ![SHELL, MEDIA].includes(k)).map(k => caches.delete(k)))))
  self.clients.claim()
})

const cacheFirst = async (req, name) => {
  const hit = await caches.match(req)
  if (hit) return hit
  const res = await fetch(req)
  if (res.ok && res.status === 200) (await caches.open(name)).put(req, res.clone())
  return res
}
const networkFirst = async (req, fallback) => {
  try {
    const res = await fetch(req)
    if (res.ok) (await caches.open(SHELL)).put(fallback || req, res.clone())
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
  if (url.pathname.startsWith('/dict/')) return e.respondWith(cacheFirst(req, MEDIA)) // versioned file name
  if (url.pathname.startsWith('/audio/') && url.pathname.endsWith('.mp3')) return e.respondWith(cacheFirst(req, MEDIA))
  e.respondWith(networkFirst(req))
})
