import { defineConfig } from 'vite'
import react from '@vitejs/plugin-react'

// After the app is built, add the public pages (home page, /learn/, sitemap): see site/build.mjs.
const publicPages = {
  name: 'public-pages', apply: 'build',
  async closeBundle() { const { buildSite } = await import('./site/build.mjs'); console.log(`public pages: ${buildSite('dist')}`) },
}
// Local dev talks to the hosted API (Neon) so this copy can sync too, using the bearer sync key.
export default defineConfig({
  plugins: [react(), publicPages],
  server: { proxy: { '/api': { target: 'https://lantern-hsk.vercel.app', changeOrigin: true, secure: true } } },
})
