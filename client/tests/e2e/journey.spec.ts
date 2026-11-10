import AxeBuilder from '@axe-core/playwright'
import { type Page, expect, test } from '@playwright/test'

async function expectNoSeriousA11y(page: Page, label: string) {
  const results = await new AxeBuilder({ page }).withTags(['wcag2a', 'wcag2aa']).analyze()
  const serious = results.violations.filter((v) => ['serious', 'critical'].includes(v.impact ?? ''))
  expect(serious, `${label}: ${JSON.stringify(serious.map((v) => v.id))}`).toEqual([])
}

/** Fills and submits the transaction dialog, waiting until the API stored it. */
async function addTransaction(
  page: Page,
  t: { type: 'Income' | 'Expense'; title: string; amount: string; category?: string },
) {
  await page.getByRole('button', { name: 'Add transaction' }).first().click()
  const dialog = page.getByRole('dialog')
  await dialog.getByText(t.type, { exact: true }).click()
  await dialog.getByLabel('Title').fill(t.title)
  await dialog.getByLabel('Amount').fill(t.amount)
  if (t.category) await dialog.getByLabel('Category').selectOption({ label: t.category })
  const saved = page.waitForResponse(
    (r) => r.url().endsWith('/api/v1/transactions') && r.request().method() === 'POST',
  )
  await dialog.getByRole('button', { name: 'Add transaction' }).click()
  expect((await saved).status()).toBe(201)
  await expect(dialog).toBeHidden()
}

/**
 * The core journey with a fresh account: sign up -> create a category ->
 * set a budget -> record income and expenses -> see them on the dashboard
 * -> filter, edit and delete -> delete the account.
 */
test('new user can budget, record transactions and delete the account', async ({ page }) => {
  const id = `${Date.now()}`
  const email = `e2e.${id}@example.com`
  const password = 'E2e-password-1'

  await page.goto('/signup')
  await page.getByRole('textbox', { name: 'E-mail' }).fill(email)
  await page.getByRole('textbox', { name: 'Username' }).fill(`e2e${id.slice(-8)}`)
  await page.getByLabel('Password', { exact: true }).fill(password)
  await page.getByLabel('Confirm password').fill(password)
  await page.getByRole('button', { name: 'Create account' }).click()
  await expect(page).toHaveURL(/\/dashboard/)
  await expect(page.getByText(/Nothing recorded in/)).toBeVisible()
  await expectNoSeriousA11y(page, '/dashboard (empty)')

  // Category, then a budget for it this month.
  await page.getByRole('link', { name: 'Categories', exact: true }).first().click()
  await page.getByLabel('New category').fill('Groceries')
  await page.getByRole('button', { name: 'Add category' }).click()
  await expect(page.getByRole('list', { name: 'Categories' })).toContainText('Groceries')
  await expectNoSeriousA11y(page, '/categories')

  await page.getByRole('link', { name: 'Budgets', exact: true }).first().click()
  await page.getByLabel('Monthly limit').fill('100')
  await page.getByRole('button', { name: 'Set budget' }).click()
  await expect(page.getByRole('list', { name: 'Budgets' })).toContainText('Groceries')
  await expectNoSeriousA11y(page, '/budgets')

  // Income and two expenses.
  await page.getByRole('link', { name: 'Transactions', exact: true }).first().click()
  await expect(page.getByText('No transactions yet')).toBeVisible()
  await addTransaction(page, { type: 'Income', title: 'Salary', amount: '2000' })
  await addTransaction(page, {
    type: 'Expense',
    title: 'Supermarket',
    amount: '120.50',
    category: 'Groceries',
  })
  await addTransaction(page, { type: 'Expense', title: 'Bus ticket', amount: '2.40' })
  await expect(page.getByRole('row')).toHaveCount(4)
  await expectNoSeriousA11y(page, '/transactions')

  // The dashboard reflects them, including the over-spent budget.
  await page.getByRole('link', { name: 'Dashboard', exact: true }).first().click()
  const summary = page.getByRole('region', { name: 'Month summary' })
  await expect(summary).toContainText('2,000.00')
  await expect(summary).toContainText('122.90')
  await expect(summary).toContainText('1,877.10')
  await expect(page.getByTestId('monthly-chart')).toBeVisible()
  await page.getByRole('link', { name: 'Budgets', exact: true }).first().click()
  await expect(page.getByText(/20\.50 over budget/)).toBeVisible()

  // Search filters the list; edit and delete work.
  await page.getByRole('link', { name: 'Transactions', exact: true }).first().click()
  await page.getByRole('searchbox', { name: 'Search' }).fill('bus')
  await expect(page.getByRole('row')).toHaveCount(2)
  await page.getByRole('button', { name: 'Edit Bus ticket' }).click()
  await page.getByRole('dialog').getByLabel('Amount').fill('3.10')
  await page.getByRole('button', { name: 'Save changes' }).click()
  await expect(page.getByRole('row').nth(1)).toContainText('3.10')
  await page.getByRole('button', { name: 'Delete Bus ticket' }).click()
  await page.getByRole('dialog').getByRole('button', { name: 'Delete' }).click()
  await expect(page.getByText('No transactions match these filters')).toBeVisible()

  // Delete the account; afterwards the credentials no longer work.
  await page.goto('/account')
  await page.getByRole('button', { name: 'Delete account…' }).click()
  await page.getByRole('dialog').getByLabel('Confirm with your password').fill(password)
  await page.getByRole('button', { name: 'Delete permanently' }).click()
  await expect(page).toHaveURL(/\/$/)

  await page.goto('/login')
  await page.getByRole('textbox', { name: 'E-mail' }).fill(email)
  await page.getByLabel('Password', { exact: true }).fill(password)
  await page.getByRole('button', { name: 'Log in' }).last().click()
  await expect(page.getByText(/incorrect/i)).toBeVisible()
})
