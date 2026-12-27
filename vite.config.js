import { defineConfig } from 'vite'
import react from '@vitejs/plugin-react'
// Local dev talks to the hosted API (Neon) so this copy can sync too, using the bearer sync key.
export default defineConfig({
  plugins: [react()],
  server: { proxy: { '/api': { target: 'https://lantern-hsk.vercel.app', changeOrigin: true, secure: true } } },
})
