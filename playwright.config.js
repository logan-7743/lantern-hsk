import { defineConfig } from '@playwright/test'

// Runs against the production build in dist/, so run `npm run build` first.
// GitHub uses Playwright's own Chromium. Anywhere else it uses the installed Google Chrome (in a separate, temporary
// profile), so there is nothing extra to download; PW_CHANNEL picks another browser, e.g. msedge.
const PORT = +process.env.PW_PORT || 4174
export default defineConfig({
  testDir: 'tests/browser',
  fullyParallel: true,
  retries: process.env.CI ? 1 : 0,
  timeout: 30_000,
  reporter: process.env.CI ? [['github'], ['list']] : 'list',
  use: { launchOptions: { args: ['--mute-audio'] }, channel: process.env.CI ? undefined : process.env.PW_CHANNEL || 'chrome', baseURL: `http://127.0.0.1:${PORT}`, viewport: { width: 390, height: 844 }, hasTouch: true, isMobile: true, trace: 'retain-on-failure', serviceWorkers: 'block' },
  webServer: { command: `npm run preview -- --port ${PORT} --strictPort --host 127.0.0.1`, url: `http://127.0.0.1:${PORT}`, reuseExistingServer: false },
})
