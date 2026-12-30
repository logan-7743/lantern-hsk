import { defineConfig } from 'vite'
import react from '@vitejs/plugin-react'

// After the app is built, add the public pages (home page, /learn/, sitemap): see site/build.mjs.
const publicPages = {
  name: 'public-pages', apply: 'build',
  async closeBundle() { const { buildSite } = await import('./site/build.mjs'); console.log(`public pages: ${buildSite('dist')}`) },
}
// Stroke-order files for the writing pad, from the hanzi-writer-data package: see scripts/strokes.mjs.
const strokes = {
  name: 'strokes',
  async configureServer(s) { s.middlewares.use((await import('./scripts/strokes.mjs')).strokesMiddleware) },
  async closeBundle() { if (this.environment?.mode !== 'dev') console.log(`stroke files: ${(await import('./scripts/strokes.mjs')).copyStrokes('dist')}`) },
}
// Local dev talks to the hosted API (Neon) so this copy can sync too, using the bearer sync key.
export default defineConfig({
  plugins: [react(), publicPages, strokes],
  server: { proxy: { '/api': { target: 'https://lanternhsk.com', changeOrigin: true, secure: true } } },
})
