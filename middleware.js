import { COOKIE, OWNER, readCookie, verifyToken } from './api/_session.js'

// Everything except the sign-in page and its assets requires a valid session.
export const config = {
  matcher: ['/((?!watch/|login\\.html|privacy\\.html|api/login|sw\\.js|icons/|manifest\\.webmanifest|favicon).*)'],
}

export default async function middleware(request) {
  const user = await verifyToken(readCookie(request.headers.get('cookie'), COOKIE), process.env.SESSION_SECRET)
  const url = new URL(request.url)
  if (user) {
    // Caption files for other creators' videos (public/subs/<video id>.json) are the owner's private study copies.
    // Everyone else gets the videos as plain embeds; only the app's own episodes (ep-*) have subtitles for all.
    const m = url.pathname.match(/^\/subs\/(.+)\.json$/)
    if (m && user !== OWNER && m[1] !== 'index' && !m[1].startsWith('ep-')) return new Response('{"error":"not available"}', { status: 404, headers: { 'content-type': 'application/json' } })
    return // continue to the app
  }
  // Scripts on the Mac (and localhost dev) may still use the bearer sync key for the API.
  if (url.pathname.startsWith('/api/')) {
    if (request.headers.get('authorization')) return
    return new Response(JSON.stringify({ error: 'Sign in required' }), { status: 401, headers: { 'content-type': 'application/json' } })
  }
  const next = url.pathname + url.search
  return Response.redirect(new URL(`/login.html${next && next !== '/' ? `?next=${encodeURIComponent(next)}` : ''}`, url), 302)
}
