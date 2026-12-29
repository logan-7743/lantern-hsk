// Tells Bing and the other IndexNow search engines about the public pages (ChatGPT and Copilot search lean on Bing).
// Run after a deploy that adds or changes public pages:  node site/indexnow.mjs
import { SITE, INDEXNOW, pages } from './build.mjs'
const r = await fetch('https://api.indexnow.org/indexnow', {
  method: 'POST', headers: { 'content-type': 'application/json; charset=utf-8' },
  body: JSON.stringify({ host: new URL(SITE).host, key: INDEXNOW, keyLocation: `${SITE}/${INDEXNOW}.txt`, urlList: pages.map(p => SITE + p.path) }),
})
console.log(`IndexNow: ${r.status} for ${pages.length} pages`, (await r.text()).slice(0, 200))
