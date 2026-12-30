import { COOKIE, OWNER, readCookie, verifyToken } from './api/_session.js'

// Everything except the sign-in page and its assets requires a valid session.
export const config = {
  matcher: ['/((?!logan(?:/|$)|api/links$|watch/|login\\.(?:html|js)|learn/|robots\\.txt|sitemap\\.xml|llms\\.txt|b7c1e0d94f5a4e2c8a63d17f20be9c58\\.txt|privacy\\.html|api/login|sw\\.js|icons/|manifest\\.webmanifest|favicon).*)'],
}

export function captionsAllowed(pathname) {
  let path = pathname
  try { for (let i = 0; i < 5 && path.includes('%'); i++) path = decodeURIComponent(path) } catch { return false }
  if (path.includes('%')) return false
  return !/(^|[/\\])subs([/\\]|$)/i.test(path) || /^\/subs\/(index|ep-[\w-]+)\.json$/.test(path)
}

// The owner's dashboard. Decoded first for the same reason as captionsAllowed; anything undecodable counts as private.
export function isStudio(pathname) {
  let path = pathname
  try { for (let i = 0; i < 5 && path.includes('%'); i++) path = decodeURIComponent(path) } catch { return true }
  return path.includes('%') || /^[/\\]+(api[/\\]+)?studio([/\\.]|$)/i.test(path)
}
const notFound = () => new Response('Not found', { status: 404, headers: { 'content-type': 'text/plain', 'cache-control': 'no-store' } })

export default async function middleware(request) {
  const user = await verifyToken(readCookie(request.headers.get('cookie'), COOKIE), process.env.SESSION_SECRET)
  const url = new URL(request.url)
  // Private to the owner, and to everyone else it does not exist. Uploads carry their own key, checked in api/studio.js.
  if (isStudio(url.pathname) && user !== OWNER) return url.pathname === '/api/studio' && request.headers.get('authorization') ? undefined : notFound()
  if (user) {
    // Caption files for other creators' videos (public/subs/<video id>.json) are the owner's private study copies.
    // Everyone else gets the videos as plain embeds; only the app's own episodes (ep-*) have subtitles for all.
    // The address is decoded first and only the exact allowed names pass: the static server also accepts spellings such
    // as /%73ubs/x.json or /subs/x.json/, so a pattern for what to block would miss some.
    if (user !== OWNER && !captionsAllowed(url.pathname)) return new Response('{"error":"not available"}', { status: 404, headers: { 'content-type': 'application/json' } })
    return // continue to the app
  }
  // Scripts on the Mac (and localhost dev) may still use the bearer sync key for the API.
  if (url.pathname.startsWith('/api/')) {
    if (request.headers.get('authorization')) return
    return new Response(JSON.stringify({ error: 'Sign in required' }), { status: 401, headers: { 'content-type': 'application/json' } })
  }
  // The front door: visitors who are not signed in get the public home page (built by site/build.mjs) at /.
  if (url.pathname === '/') return new Response(null, { headers: { 'x-middleware-rewrite': new URL('/welcome.html', url).toString() } })
  const next = url.pathname + url.search
  return Response.redirect(new URL(`/login.html${next && next !== '/' ? `?next=${encodeURIComponent(next)}` : ''}`, url), 302)
}
