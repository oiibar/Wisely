// Captures the README screenshots from a running, seeded stack and renders
// public/og-image.png. Usage (from client/):
//
//   docker compose up -d --wait && docker compose run --rm seed   # repo root
//   PW_CHANNEL=chrome node scripts/capture-screenshots.mjs
//
// Screenshots land in ../docs/screenshots. Nothing is faked: every image is
// the real app with the deterministic seed data.
import { chromium, devices } from '@playwright/test'
import { mkdirSync } from 'node:fs'
import { fileURLToPath } from 'node:url'

const BASE = process.env.E2E_BASE_URL ?? 'http://localhost:3200'
const OUT = fileURLToPath(new URL('../../docs/screenshots/', import.meta.url))
const PUBLIC = fileURLToPath(new URL('../public/', import.meta.url))
mkdirSync(OUT, { recursive: true })

const browser = await chromium.launch({ channel: process.env.PW_CHANNEL || undefined })

async function login(page) {
  await page.goto(`${BASE}/login`)
  await page.getByRole('textbox', { name: 'E-mail' }).fill('demo@wisely.dev')
  await page.getByLabel('Password', { exact: true }).fill('Demo-password-1')
  await page.getByRole('button', { name: 'Log in' }).last().click()
  await page.waitForURL(/\/dashboard/)
}

// Desktop
const desktop = await browser.newContext({
  viewport: { width: 1440, height: 900 },
  colorScheme: 'dark',
})
const page = await desktop.newPage()
await page.goto(BASE)
await page.screenshot({ path: `${OUT}landing.png` })
await login(page)
await page.getByTestId('monthly-chart').locator('svg').first().waitFor()
await page.waitForTimeout(800) // let the bar animation finish
await page.screenshot({ path: `${OUT}dashboard.png` })
await page.goto(`${BASE}/transactions`)
await page.getByRole('row').nth(5).waitFor()
await page.screenshot({ path: `${OUT}transactions.png` })
await page.getByRole('button', { name: 'Add transaction' }).click()
await page.getByRole('dialog').waitFor()
await page.screenshot({ path: `${OUT}transaction-form.png` })
await page.keyboard.press('Escape')
await page.goto(`${BASE}/budgets`)
await page.getByRole('list', { name: 'Budgets' }).waitFor()
await page.screenshot({ path: `${OUT}budgets.png` })
await desktop.close()

// Mobile
const mobile = await browser.newContext({ ...devices['Pixel 7'], colorScheme: 'dark' })
const m = await mobile.newPage()
await login(m)
await m.getByTestId('monthly-chart').locator('svg').first().waitFor()
await m.waitForTimeout(800)
await m.screenshot({ path: `${OUT}mobile-dashboard.png`, fullPage: true })
await mobile.close()

// Open Graph image (1200x630), rendered from the real landing hero.
const og = await browser.newContext({ viewport: { width: 1200, height: 630 }, colorScheme: 'dark' })
const o = await og.newPage()
await o.goto(BASE)
await o.addStyleTag({
  content: 'header, footer, section[aria-labelledby="features"] { display: none !important }',
})
await o.screenshot({ path: `${PUBLIC}og-image.png` })
await og.close()

await browser.close()
console.log(`Screenshots written to ${OUT} and ${PUBLIC}og-image.png`)
