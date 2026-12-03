import { chromium, expect } from '@playwright/test'
import fs from 'node:fs/promises'
import crypto from 'node:crypto'
const browser = await chromium.launch()
const result = {}
try {
  for (const group of ['desktop', 'mobile']) {
    result[group] = {}
    for (const persona of ['client', 'admin', 'audit']) {
      const context = await browser.newContext()
      const page = await context.newPage()
      const account = {
        email: `qa160-${persona}-${crypto.randomUUID()}@example.invalid`,
        password: crypto.randomBytes(18).toString('base64url'),
      }
      await page.goto(`${process.env.QA_URL}/auth`)
      await expect(async () => {
        await page.getByRole('button', { name: 'Sign In', exact: true }).click()
        await expect(page.getByRole('heading', { level: 1 })).toHaveText(/welcome back|sign in/i, {
          timeout: 700,
        })
      }).toPass({ timeout: 30000 })
      await page.getByRole('button', { name: 'Sign Up', exact: true }).click()
      await expect(page.getByRole('heading', { level: 1 })).toHaveText(/create account/i)
      await page.getByLabel('Name', { exact: true }).fill('QA Zoë 李')
      await page.getByLabel('Email', { exact: true }).fill(account.email)
      await page.getByLabel('Password', { exact: true }).fill(account.password)
      const response = page.waitForResponse((r) => r.url().includes('/api/auth/sign-up/email'))
      await page.getByRole('button', { name: 'Create Account', exact: true }).click()
      const signup = await response
      if (signup.status() !== 200) throw Error('signup status ' + signup.status())
      const principal = await (
        await context.request.get(`${process.env.QA_URL}/api/auth/get-session`)
      ).json()
      const jwt = await (
        await context.request.get(`${process.env.QA_URL}/api/auth/convex/token`)
      ).json()
      result[group][persona] = { ...account, userId: principal.user.id, token: jwt.token }
      await fs.writeFile(process.env.QA_ACCOUNTS, JSON.stringify(result), { mode: 0o600 })
      await context.close()
    }
  }
} finally {
  await browser.close()
}
