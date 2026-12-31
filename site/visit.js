// Counts one opening of a public page: only which kind of page is sent (see api/links.js). No cookies, no ids.
const p = location.pathname
const to = p === '/' ? 'page_home' : p.startsWith('/login') ? 'page_signin' : 'page_learn'
try { navigator.sendBeacon('/api/links', JSON.stringify({ to })) } catch { /* counting never gets in the way */ }
