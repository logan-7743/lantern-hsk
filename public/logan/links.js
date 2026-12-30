// Counts a visit and which link was tapped: only the name of the link is sent (see api/links.js). No cookies, no ids.
const count = to => { try { navigator.sendBeacon('/api/links', JSON.stringify({ to })) } catch { /* counting never gets in the way */ } }
count('visit')
for (const a of document.querySelectorAll('a[data-to]')) {
  a.addEventListener('click', () => count(a.dataset.to))
  a.addEventListener('auxclick', e => e.button === 1 && count(a.dataset.to))
}
