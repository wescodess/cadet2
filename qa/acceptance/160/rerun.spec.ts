import { openSignIn, submitSignIn } from '../support/sign-in'
import { test, expect, chromium, type Locator, type Page, type TestInfo } from '@playwright/test'
import fs from 'node:fs/promises'
import os from 'node:os'
import path from 'node:path'
import { stableSpecimen } from './stable'
import { accountFor } from './account-schema'

// Both viewport widths use a mouse here so hover media queries are exercised.
test.use({ trace: 'off' })

async function persist(info: TestInfo, name: string, value: unknown) {
  const evidence = process.env.QA_EVIDENCE
  if (!evidence) throw new Error('Set QA_EVIDENCE')
  const target = path.join(evidence, info.project.name + '-' + name + '.json')
  await fs.mkdir(path.dirname(target), { recursive: true })
  await fs.writeFile(target, JSON.stringify(value, null, 2))
}

const browserErrors = new WeakMap<Page, string[]>()
test.beforeEach(({ page }) => {
  const errors: string[] = []
  page.on('pageerror', (error) => errors.push(error.message))
  page.on('console', (message) => {
    if (message.type() === 'error') errors.push(message.text())
  })
  page.on('requestfailed', (request) => {
    if (!/ERR_ABORTED/.test(request.failure()?.errorText || ''))
      errors.push(request.url() + ': ' + (request.failure()?.errorText ?? ''))
  })
  page.on('response', (response) => {
    if (response.status() >= 400)
      errors.push('HTTP ' + String(response.status()) + ' ' + response.url())
  })
  browserErrors.set(page, errors)
})
test.afterEach(async ({ page }, info) => {
  const errors = browserErrors.get(page)
  await info.attach('browser-errors.json', {
    body: JSON.stringify(errors),
    contentType: 'application/json',
  })
  expect(errors, 'REAL-USER mandatory error observer').toEqual([])
})

async function contrast(locator: Locator, placeholder = false) {
  return await locator.evaluate((el: HTMLElement, placeholder: boolean) => {
    const parse = (color: string) => {
      const canvas = document.createElement('canvas')
      canvas.width = canvas.height = 1
      const ctx = canvas.getContext('2d')
      if (!ctx) throw new Error('Canvas is unavailable')
      ctx.fillStyle = color
      ctx.fillRect(0, 0, 1, 1)
      const [red, green, blue, alpha] = ctx.getImageData(0, 0, 1, 1).data
      if (red === undefined || green === undefined || blue === undefined || alpha === undefined)
        throw new Error('Canvas did not return RGBA')
      return { red, green, blue, alpha: alpha / 255 }
    }
    const layers = []
    let node: Element | null = el
    while (node) {
      layers.unshift(getComputedStyle(node).backgroundColor)
      node = node.parentElement
    }
    function paint(fg: ReturnType<typeof parse>, bg: number[], alpha = fg.alpha) {
      const [red, green, blue] = bg
      if (red === undefined || green === undefined || blue === undefined)
        throw new Error('RGB background is incomplete')
      return [
        fg.red * alpha + red * (1 - alpha),
        fg.green * alpha + green * (1 - alpha),
        fg.blue * alpha + blue * (1 - alpha),
      ]
    }
    let bg = [255, 255, 255]
    for (const layer of layers) bg = paint(parse(layer), bg)
    const style = getComputedStyle(el, placeholder ? '::placeholder' : null)
    const fg = parse(style.color)
    const opacity = Number(style.opacity) * fg.alpha
    const painted = paint(fg, bg, opacity)
    const lum = (c: number[]) =>
      c
        .map((v) => v / 255)
        .map((v) => (v <= 0.04045 ? v / 12.92 : ((v + 0.055) / 1.055) ** 2.4))
        .reduce((s, v, i) => s + v * ([0.2126, 0.7152, 0.0722][i] ?? 0), 0)
    const a = lum(painted),
      b = lum(bg)
    return {
      text: placeholder ? el.getAttribute('placeholder') : el.textContent,
      color: style.color,
      opacity,
      layers,
      background: bg,
      ratio: (Math.max(a, b) + 0.05) / (Math.min(a, b) + 0.05),
    }
  }, placeholder)
}

test.describe('audit hover with mouse', () => {
  test.use({ isMobile: false, hasTouch: false })
  test('J160-12 admitted admin audit controls meet text AA on hover', async ({ page }, info) => {
    // #160 AC1: every text/state pair meets WCAG AA; dispatch requires 4.5:1.
    await page.emulateMedia({ colorScheme: 'light' })
    const account = await accountFor(info.project.name, 'audit')
    await page.goto('/auth')
    await openSignIn(page)
    await submitSignIn(page, account, 'Sign In')
    await expect(page.getByRole('button', { name: 'Sign out', exact: true })).toBeVisible()
    await page.goto('/admin/audit-trail', { waitUntil: 'networkidle', timeout: 180000 })
    await expect(page.getByRole('heading', { name: /audit trail/i }).first()).toBeVisible()
    await info.attach('pointer.json', {
      body: JSON.stringify(
        await page.evaluate(() => ({
          width: innerWidth,
          hover: matchMedia('(hover: hover)').matches,
        })),
      ),
      contentType: 'application/json',
    })
    await info.attach('audit.yml', {
      body: await page.getByRole('main').ariaSnapshot(),
      contentType: 'text/plain',
    })
    await persist(
      info,
      'pagination-layout',
      await page
        .getByRole('button', { name: 'Load more events', exact: true, includeHidden: true })
        .evaluateAll((els) =>
          els.map((el) => ({
            text: el.textContent,
            display: getComputedStyle(el).display,
            width: el.getBoundingClientRect().width,
            height: el.getBoundingClientRect().height,
            ancestors: [
              ...(function* () {
                let p = el.parentElement
                while (p) {
                  yield getComputedStyle(p).display
                  p = p.parentElement
                }
              })(),
            ],
          })),
        ),
    )
    const controls = page.getByRole('main').getByRole('button')
    const rows = []
    for (const control of await controls.all()) {
      if (!(await control.isVisible())) continue
      const text = (await control.innerText()).trim()
      if (
        !/^(All actions|Pathway changes|Pathway rules|Evidence changes|Recommendation actions|Governance settings|Reset|Load more events)$/.test(
          text,
        )
      )
        continue
      await control.hover()
      // Poll painted styles until their CSS hover transition completes, no fixed delay.
      let previous = ''
      await expect(async () => {
        const current = JSON.stringify(await contrast(control))
        const stable = current === previous
        previous = current
        expect(stable).toBe(true)
      }).toPass({ timeout: 5000 })
      const measured = await contrast(control)
      rows.push({ control: text, ...measured })
      expect.soft(measured.ratio, text + ' hovered text AA').toBeGreaterThanOrEqual(4.5)
    }
    const search = page.getByRole('textbox').first()
    await expect(search).toBeVisible()
    const placeholder = await contrast(search, true)
    rows.push({ control: 'search placeholder', ...placeholder })
    expect.soft(placeholder.ratio).toBeGreaterThanOrEqual(4.5)
    await persist(info, 'hover-contrast', rows)
    await info.attach('hover-contrast.json', {
      body: JSON.stringify(rows, null, 2),
      contentType: 'application/json',
    })
    expect
      .soft(
        rows.filter((r) => /Load more events/i.test(r.control)).length,
        'Visible pagination copy measured; complementary copy covered by other viewport',
      )
      .toBe(1)
    expect.soft(rows.some((r) => /Reset/.test(r.control))).toBe(true)
    await page.screenshot({ path: info.outputPath('audit-hover.png'), fullPage: true })
  })
})

// DESIGN.md:389-395, proof timing amendment 2026-11-22.
async function checkLayout(page: Page, info: TestInfo, label: string) {
  await info.attach(label + '-roles.yml', {
    body: await page.getByRole('main').ariaSnapshot(),
    contentType: 'text/plain',
  })
  const measurement = await page.getByRole('main').evaluate((main: HTMLElement) => {
    const doc = document.documentElement
    return {
      innerWidth,
      devicePixelRatio,
      scrollWidth: doc.scrollWidth,
      clientWidth: doc.clientWidth,
      overflowingText: [...main.getElementsByTagName('*')]
        .filter((el) => {
          const s = getComputedStyle(el)
          return (
            ['P', 'H1', 'H2', 'H3', 'LABEL'].includes(el.tagName) &&
            s.display !== 'none' &&
            el.scrollWidth > el.clientWidth + 1
          )
        })
        .map((el) => ({ text: el.textContent, width: el.clientWidth, scroll: el.scrollWidth })),
    }
  })
  await persist(info, label, measurement)
  await info.attach(label + '.json', {
    body: JSON.stringify(measurement, null, 2),
    contentType: 'application/json',
  })
  expect.soft(measurement.scrollWidth).toBeLessThanOrEqual(measurement.clientWidth + 1)
  expect.soft(measurement.overflowingText).toEqual([])
  const name = page.getByRole('textbox', { name: 'Name', exact: true }).first()
  await name.fill('Oluwaseun Adébáyọ̀-Fitzgerald, Nguyễn Thị Minh Khai, Siobhán Ní Bhriain')
  await expect(name).toHaveValue(/Oluwaseun/)
  await page.getByRole('button', { name: 'Continue', exact: true }).first().click()
  await page.keyboard.press('Tab')
  const save = page.getByRole('button', { name: 'Save and finish later', exact: true }).first()
  await expect(save).toBeFocused()
  const focus = await save.evaluate((el: HTMLElement) => {
    const s = getComputedStyle(el),
      r = el.getBoundingClientRect()
    const hit = document.elementFromPoint(r.left + r.width / 2, r.top + r.height / 2)
    return {
      outline: s.outline,
      outlineVisible: s.outlineStyle !== 'none' && parseFloat(s.outlineWidth) > 0,
      shadow: s.boxShadow,
      visible:
        r.top >= 0 &&
        r.bottom <= innerHeight &&
        r.left >= 0 &&
        r.right <= innerWidth &&
        !!hit &&
        (hit === el || el.contains(hit)),
    }
  })
  await persist(info, label + '-focus', focus)
  await info.attach(label + '-focus.json', {
    body: JSON.stringify(focus),
    contentType: 'application/json',
  })
  expect.soft(focus.visible).toBe(true)
  expect.soft(focus.outlineVisible || focus.shadow !== 'none').toBe(true)
  await page.screenshot({ path: info.outputPath(label + '.png'), fullPage: true })
}

test('J160-10 specimen reflows at 320 CSS px', async ({ page }, info) => {
  await page.setViewportSize({ width: 320, height: 844 })
  await stableSpecimen(page, info)
  await checkLayout(page, info, 'reflow-320')
})

test('J160-11 specimen supports actual 200 percent browser zoom', async ({ browserName }, info) => {
  expect(browserName).toBe('chromium')
  const profile = await fs.mkdtemp(path.join(os.tmpdir(), 'qa160-zoom-'))
  const extension = path.join(import.meta.dirname, 'zoom-extension')
  const context = await chromium.launchPersistentContext(profile, {
    channel: 'chromium',
    headless: true,
    colorScheme: 'light',
    viewport: { width: 1280, height: 900 },
    args: [`--disable-extensions-except=${extension}`, `--load-extension=${extension}`],
    recordVideo: { dir: info.outputPath('zoom-video') },
  })
  const errors: string[] = []
  try {
    const page = await context.newPage()
    page.on('requestfailed', (request) => {
      if (!/ERR_ABORTED/.test(request.failure()?.errorText || ''))
        errors.push(request.url() + ': ' + (request.failure()?.errorText ?? ''))
    })
    page.on('pageerror', (error) => errors.push(error.message))
    page.on('console', (message) => {
      if (message.type() === 'error') errors.push(message.text())
    })
    page.on('response', (response) => {
      if (response.status() >= 400)
        errors.push('HTTP ' + String(response.status()) + ' ' + response.url())
    })
    const site = process.env.QA_URL
    if (!site) throw new Error('Set QA_URL')
    await page.goto(new URL('/dev/relay', site).href, {
      waitUntil: 'networkidle',
      timeout: 180000,
    })
    const worker = context.serviceWorkers()[0] || (await context.waitForEvent('serviceworker'))
    const before = await page.getByRole('main').innerText()
    const beforeMetrics = await page.evaluate(() => ({ width: innerWidth, dpr: devicePixelRatio }))
    const zoom = await worker.evaluate(async () => {
      const { chrome } = globalThis as typeof globalThis & {
        chrome: {
          tabs: {
            query: (filter: Record<string, never>) => Promise<{ id: number; url?: string }[]>
            setZoom: (id: number, factor: number) => Promise<void>
            getZoom: (id: number) => Promise<number>
          }
        }
      }
      const tabs = await chrome.tabs.query({})
      const tab = tabs.find((candidate) => candidate.url?.includes('/dev/relay'))
      if (!tab) throw new Error('Specimen tab is unavailable')
      await chrome.tabs.setZoom(tab.id, 2)
      return chrome.tabs.getZoom(tab.id)
    })
    await expect.poll(() => page.evaluate(() => innerWidth)).toBe(640)
    const afterMetrics = await page.evaluate(() => ({ width: innerWidth, dpr: devicePixelRatio }))
    await persist(info, 'native-browser-zoom', {
      zoom,
      beforeMetrics,
      afterMetrics,
      physicalViewport: 1280,
      method: 'chrome.tabs.setZoom',
    })
    await info.attach('native-browser-zoom.json', {
      body: JSON.stringify({
        zoom,
        beforeMetrics,
        afterMetrics,
        physicalViewport: 1280,
        method: 'chrome.tabs.setZoom',
      }),
      contentType: 'application/json',
    })
    expect(zoom).toBe(2)
    expect(beforeMetrics.width).toBe(1280)
    expect(afterMetrics.width).toBe(640)
    expect(afterMetrics.dpr / beforeMetrics.dpr).toBe(2)
    await expect(page.getByRole('heading', { level: 1 })).toContainText(/Relay/)
    expect(await page.getByRole('main').innerText(), 'Zoom preserves specimen content').toBe(before)
    await checkLayout(page, info, 'zoom-200')
    expect(errors).toEqual([])
  } finally {
    await info.attach('zoom-errors.json', {
      body: JSON.stringify(errors),
      contentType: 'application/json',
    })
    await context.close()
    await fs.rm(profile, { recursive: true, force: true })
  }
})
