import AxeBuilder from '@axe-core/playwright'
import { expect, test } from '@playwright/test'

test.describe('public pages', () => {
  test('landing page renders and links to signup', async ({ page }) => {
    await page.goto('/')
    await expect(page).toHaveTitle(/Wisely/)
    await expect(page.getByRole('heading', { level: 1 })).toContainText(
      'Know where your money goes',
    )
    await page.getByRole('link', { name: 'Create a free account' }).click()
    await expect(page).toHaveURL(/\/signup$/)
    await expect(page.getByRole('heading', { name: 'Create your account' })).toBeVisible()
  })

  test('protected pages redirect to login and keep the target', async ({ page }) => {
    await page.goto('/transactions')
    await expect(page).toHaveURL(/\/login\?redirect=%2Ftransactions/)
  })

  test('unknown routes show the 404 page', async ({ page }) => {
    await page.goto('/does-not-exist')
    await expect(page.getByRole('heading', { name: 'Page not found' })).toBeVisible()
  })

  test('wrong credentials show an error and keep the user on login', async ({ page }) => {
    await page.goto('/login')
    await page.getByRole('textbox', { name: 'E-mail' }).fill('nobody@example.com')
    await page.getByLabel('Password', { exact: true }).fill('Wrong-password-1')
    await page.getByRole('button', { name: 'Log in' }).last().click()
    await expect(page.getByText(/incorrect/i)).toBeVisible()
    await expect(page).toHaveURL(/\/login/)
  })

  test('public pages have no serious accessibility violations', async ({ page }) => {
    for (const path of ['/', '/login', '/signup']) {
      await page.goto(path)
      await expect(page.getByRole('heading', { level: 1 })).toBeVisible()
      const results = await new AxeBuilder({ page }).withTags(['wcag2a', 'wcag2aa']).analyze()
      const serious = results.violations.filter((v) =>
        ['serious', 'critical'].includes(v.impact ?? ''),
      )
      expect(serious, `${path}: ${JSON.stringify(serious.map((v) => v.id))}`).toEqual([])
    }
  })
})
