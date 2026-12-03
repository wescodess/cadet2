import { expect, type Page, type TestInfo } from '@playwright/test'

export async function stableSpecimen(page: Page, info: TestInfo) {
  let navigations = 0
  page.on('framenavigated', (frame) => {
    if (frame === page.mainFrame()) navigations++
  })
  for (let warm = 0; warm < 2; warm++) {
    await page.goto('/dev/relay', { waitUntil: 'networkidle', timeout: 180000 })
    await expect(page.getByRole('button', { name: 'Continue', exact: true }).first()).toBeVisible()
    const check = page
      .getByRole('checkbox', { name: 'I have checked these details', exact: true })
      .first()
    await check.check()
    await expect(check).toBeChecked()
    await check.uncheck()
    await expect(check).not.toBeChecked()
    const before = navigations
    await page.waitForLoadState('networkidle')
    expect(
      navigations,
      'Stable navigation count after route compilation and visible hydration',
    ).toBe(before)
  }
  await info.attach('readiness.json', {
    body: JSON.stringify({ warmNavigations: navigations }),
    contentType: 'application/json',
  })
}
