import { defineConfig, devices } from '@playwright/test'

/**
 * End-to-end tests run against a fully started stack (web + API + DB),
 * e.g. `docker compose up -d` or the CI job. Set E2E_BASE_URL to target
 * another environment. Locally the installed Chrome can be used with
 * PW_CHANNEL=chrome; CI installs Playwright's Chromium.
 */
const baseURL = process.env.E2E_BASE_URL ?? 'http://localhost:3200'
const channel = process.env.PW_CHANNEL || undefined

export default defineConfig({
  testDir: './tests/e2e',
  fullyParallel: false,
  forbidOnly: !!process.env.CI,
  retries: process.env.CI ? 1 : 0,
  workers: 1,
  reporter: process.env.CI ? [['github'], ['html', { open: 'never' }]] : [['list']],
  timeout: 30_000,
  use: {
    baseURL,
    trace: 'retain-on-failure',
    screenshot: 'only-on-failure',
  },
  projects: [
    { name: 'desktop', use: { ...devices['Desktop Chrome'], channel } },
    { name: 'mobile', use: { ...devices['Pixel 7'], channel }, testMatch: /smoke/ },
  ],
})
