import { chromium } from '@playwright/test'
import fs from 'node:fs/promises'
const dir = process.env.QA_EVIDENCE
await fs.mkdir(dir, { recursive: true })
const browser = await chromium.launch()
try {
  const context = await browser.newContext({
    recordVideo: { dir },
    viewport: { width: 1440, height: 900 },
  })
  await context.tracing.start({ screenshots: true, snapshots: true, sources: true })
  const page = await context.newPage()
  page.setDefaultNavigationTimeout(180000)
  await page.goto(`${process.env.QA_URL}/dev/relay`)
  await page.getByRole('heading').first().waitFor()
  await fs.writeFile(dir + '/snapshot.txt', await page.getByRole('main').ariaSnapshot())
  await page.screenshot({ path: dir + '/specimen.png', fullPage: true })
  await context.tracing.stop({ path: dir + '/trace.zip' })
  await context.close()
} finally {
  await browser.close()
}
