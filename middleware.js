import { COOKIE, readCookie, verifyToken } from './api/_session.js'

// Everything except the sign-in page and its assets requires a valid session.
export const config = {
  matcher: ['/((?!watch/|login\\.html|api/login|sw\\.js|icons/|manifest\\.webmanifest|favicon).*)'],
}

export default async function middleware(request) {
  const user = await verifyToken(readCookie(request.headers.get('cookie'), COOKIE), process.env.SESSION_SECRET)
  if (user) return // continue to the app
  const url = new URL(request.url)
  // Scripts on the Mac (and localhost dev) may still use the bearer sync key for the API.
  if (url.pathname.startsWith('/api/')) {
    if (request.headers.get('authorization')) return
    return new Response(JSON.stringify({ error: 'Sign in required' }), { status: 401, headers: { 'content-type': 'application/json' } })
  }
  const next = url.pathname + url.search
  return Response.redirect(new URL(`/login.html${next && next !== '/' ? `?next=${encodeURIComponent(next)}` : ''}`, url), 302)
}
