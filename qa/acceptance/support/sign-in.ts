import { expect, type Page } from '@playwright/test'

export async function openSignIn(page: Page, allowLongHeading = false) {
  await expect(async () => {
    await page.getByRole('button', { name: 'Sign In', exact: true }).click()
    const heading = expect(page.getByRole('heading', { level: 1 }))
    if (allowLongHeading) await heading.toContainText(/welcome back|sign in/i, { timeout: 700 })
    else await heading.toHaveText(/welcome back|sign in/i, { timeout: 700 })
  }).toPass({ timeout: 30000 })
}

export async function submitSignIn(
  page: Page,
  account: { email: string; password: string },
  name: string | RegExp,
) {
  await page.getByLabel('Email', { exact: true }).fill(account.email)
  await page.getByLabel('Password', { exact: true }).fill(account.password)
  await page.getByRole('button', { name, exact: true }).last().click()
}
