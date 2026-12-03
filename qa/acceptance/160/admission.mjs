import { chromium, expect } from '@playwright/test'
import fs from 'node:fs/promises'
import { ConvexHttpClient } from 'convex/browser'
const accounts = JSON.parse(await fs.readFile(process.env.QA_ACCOUNTS, 'utf8'))
const browser = await chromium.launch()
try {
  const page = await browser.newPage()
  const a = accounts.desktop.admin
  await page.goto(`${process.env.QA_URL}/auth`)
  await expect(async () => {
    await page.getByRole('button', { name: 'Sign In', exact: true }).click()
    await expect(page.getByRole('heading', { level: 1 })).toHaveText(/welcome back|sign in/i, {
      timeout: 700,
    })
  }).toPass({ timeout: 30000 })
  await page.getByLabel('Email', { exact: true }).fill(a.email)
  await page.getByLabel('Password', { exact: true }).fill(a.password)
  await page.getByRole('button', { name: 'Sign In', exact: true }).last().click()
  await expect(page.getByRole('button', { name: 'Sign out', exact: true })).toBeVisible()
  // Read-only public admission seam during environment setup, outside the journey.
  const access = await page.request.get(`${process.env.QA_URL}/api/admin/access`)
  const token = await (await page.request.get(`${process.env.QA_URL}/api/auth/convex/token`)).json()
  const client = new ConvexHttpClient(process.env.QA_CONVEX_URL, { logger: false })
  client.setAuth(token.token)
  let identity
  try {
    const status = await client.query('ragSources:getAdminStatus', {})
    identity = {
      isAdmin: status.currentUserIsAdmin,
      matchesAccount: status.currentUser?.userId === a.userId,
      hasUser: Boolean(status.currentUser),
    }
  } catch (error) {
    identity = { error: error.message }
  }
  const second = await page.request.get(`${process.env.QA_URL}/api/admin/access`)
  await fs.writeFile(
    process.env.QA_EVIDENCE + '/admission.json',
    JSON.stringify({ status: access.status(), afterTokenRead: second.status(), identity }, null, 2),
  )
  await page.goto(`${process.env.QA_URL}/admin/audit-trail`)
  await fs.writeFile(
    process.env.QA_EVIDENCE + '/audit-snapshot.txt',
    await page.getByRole('main').ariaSnapshot(),
  )
  console.log('Admission status ' + access.status())
} finally {
  await browser.close()
}
