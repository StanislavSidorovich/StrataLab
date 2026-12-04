// The class rehearsal on the LIVE site (e2e/rehearsal.prod.spec.ts): real Supabase rooms, nothing built or served here.
// Run by hand only: `npx playwright test -c playwright.rehearsal.config.ts` (base URL: REHEARSAL_URL, default https://lab.quaera.app).
// The default config (npm run e2e) ignores *.prod.spec.ts, and the deploy workflow runs no e2e at all.
import { defineConfig, devices } from '@playwright/test'

export default defineConfig({
  testDir: 'e2e',
  testMatch: /\.prod\.spec\.ts$/,
  // each run opens 2 live rooms (they live 24 h, and the server limits rooms per hour): no retries, one worker
  workers: 1,
  retries: 0,
  timeout: 600_000,
  expect: { timeout: 30_000 },
  reporter: [['list']],
  outputDir: 'test-results/rehearsal/playwright',
  use: { actionTimeout: 30_000, baseURL: process.env.REHEARSAL_URL ?? 'https://lab.quaera.app', trace: 'retain-on-failure', serviceWorkers: 'block' },
  projects: [{ name: 'rehearsal', use: { ...devices['Desktop Chrome'] } }],
})
