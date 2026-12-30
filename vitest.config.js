import { defineConfig } from 'vitest/config'

// Unit tests only. The browser tests in tests/browser run with Playwright (npm run test:browser).
export default defineConfig({ test: { include: ['tests/unit/**/*.test.js'], unstubEnvs: true } })
