import { stableSpecimen } from './stable'
import { test as base, expect } from '@playwright/test'
import fs from 'node:fs/promises'
import path from 'node:path'
import { oracle } from './oracles'
const tokens = JSON.parse(
  await fs.readFile(
    path.resolve(process.env.QA_DESIGN_RECORD_ROOT || '.', 'docs/design/system/tokens.json'),
    'utf8',
  ),
)
// DESIGN.md section 11 amendment dated 2026-11-19 adds this state.
const states = [...tokens.states, { word: 'Review requested' }]
const test = base.extend<{ observed: void }>({
  observed: [
    async ({ page }, use, info) => {
      const errors: string[] = []
      page.on('pageerror', (e) => errors.push(e.message))
      page.on('console', (m) => {
        if (m.type() === 'error' && !/Failed to load resource.*404/.test(m.text()))
          errors.push(m.text())
      })
      page.on('requestfailed', (r) => {
        if (!/ERR_ABORTED/.test(r.failure()?.errorText || ''))
          errors.push(r.url() + ': ' + r.failure()?.errorText)
      })
      page.on('response', (r) => {
        if (
          r.status() >= 400 &&
          !(r.status() === 404 && new URL(r.url()).pathname === '/dev/relay')
        )
          errors.push('HTTP ' + r.status() + ' ' + r.url())
      })
      await use()
      await info.attach('errors.json', {
        body: JSON.stringify(errors),
        contentType: 'application/json',
      })
      expect.soft(errors, oracle.a11y).toEqual([])
    },
    { auto: true },
  ],
})

test('J160-01 development specimen exposes all primitive states', async ({ page }) => {
  test.skip(process.env.QA_MODE === 'production', 'Development specimen only')
  expect((await page.goto('/dev/relay'))?.status(), oracle.specimen).toBe(200)
  await expect(page.getByRole('heading', { level: 1 }), oracle.specimen).toContainText(/Relay/i)
  for (const state of states) {
    const word = state.word.replace('{n}', '3')
    // DESIGN.md section 11 supplies the exact status words; placeholder values are specimen data.
    const label = page.getByText(new RegExp(state.word.replace('{n}', '[0-9]+')))
    await expect.soft(label.first(), oracle.states + ' ' + word).toBeVisible()
  }
  // DESIGN.md section 12.2: provenance labels, attributable signature, and save/error states.
  for (const name of ['Client components', 'Representative components']) {
    const section = page.getByRole('region', { name, exact: true })
    for (const label of ['Source', 'Effective', 'Verified as of'])
      expect
        .soft(await section.getByText(label, { exact: true }).count(), oracle.specimen)
        .toBeGreaterThanOrEqual(2)
    expect
      .soft(await section.getByRole('status').count(), oracle.specimen)
      .toBeGreaterThanOrEqual(6)
    expect.soft(await section.getByRole('alert').count(), oracle.specimen).toBeGreaterThanOrEqual(4)
    const signatures = section.getByRole('region', { name: /^Signature,/ })
    expect.soft(await signatures.count(), oracle.specimen).toBeGreaterThanOrEqual(2)
    for (const signature of await signatures.all()) {
      await expect.soft(signature, oracle.states).toContainText(/Reviewed and signed by.*licence/s)
      await expect.soft(signature, oracle.states).toContainText(/Version [0-9]+/)
      await expect
        .soft(
          signature.getByRole('link', { name: 'Check this licence on the CICC register' }),
          oracle.a11y,
        )
        .toBeVisible()
    }
  }
  await expect
    .soft(page.getByRole('navigation', { name: 'Whose turn' }).first(), oracle.a11y)
    .toBeVisible()
  await expect.soft(page.getByRole('status').first(), oracle.a11y).toBeVisible()
  await expect.soft(page.getByRole('alert').first(), oracle.a11y).toBeVisible()
})

test('J160-02 production has no specimen', async ({ page }) => {
  test.skip(process.env.QA_MODE !== 'production', 'Production artifact boundary only')
  const response = await page.goto('/dev/relay')
  expect(response?.status(), oracle.specimen).toBe(404)
  await expect(page.getByRole('heading').first(), oracle.specimen).toContainText(/404|not found/i)
})

test('J160-03 rendered tokens and every documented text and state contrast pair', async ({
  page,
}, info) => {
  test.skip(process.env.QA_MODE === 'production', 'Development specimen only')
  expect((await page.goto('/dev/relay'))?.status(), oracle.specimen).toBe(200)
  await expect(page.getByRole('heading', { level: 1 }), oracle.specimen).toContainText(/Relay/i)
  const names = [
    ...new Set([
      ...Object.keys(tokens.theme.light),
      ...Object.keys(tokens.expression.client),
      ...Object.keys(tokens.expression.representative),
      ...Object.keys(tokens.font).map((k) => 'font-' + k),
      'radius',
      'dur-1',
      'ease',
    ]),
  ]
  // Read computed values only; no DOM mutation or synthetic user action.
  const measured = await page.getByRole('heading').evaluateAll(
    (els, names) =>
      els.map((el) =>
        Object.fromEntries(
          names.map((n) => [
            n,
            getComputedStyle(el)
              .getPropertyValue('--' + n)
              .trim(),
          ]),
        ),
      ),
    names,
  )
  const norm = (v: string) => v.replace(/\s+/g, '').toLowerCase()
  const luminance = (hex: string) => {
    const rgb = hex
      .replace('#', '')
      .match(/../g)!
      .map((v) => parseInt(v, 16) / 255)
      .map((v) => (v <= 0.04045 ? v / 12.92 : ((v + 0.055) / 1.055) ** 2.4))
    return rgb[0] * 0.2126 + rgb[1] * 0.7152 + rgb[2] * 0.0722
  }
  const contrasts: any[] = []
  for (const theme of ['light', 'dark'])
    for (const expression of ['client', 'representative']) {
      const sample = measured.find(
        (v) =>
          norm(v.background) === norm(tokens.theme[theme].background) &&
          v['c-h'] === tokens.expression[expression]['c-h'],
      )
      expect(sample, oracle.specimen + ' ' + theme + ' ' + expression).toBeTruthy()
      if (!sample) continue
      const expected = {
        ...tokens.theme[theme],
        ...tokens.expression[expression],
        ...Object.fromEntries(Object.entries(tokens.font).map(([k, v]) => ['font-' + k, v])),
        radius: tokens.radius,
        ...tokens.motion,
      }
      for (const [k, v] of Object.entries(expected)) {
        const resolved = String(v).replace(/var\(--([^)]+)\)/g, (_, key) => sample[key])
        expect
          .soft(norm(sample[k] || ''), oracle.tokens + ' ' + theme + '/' + expression + '/' + k)
          .toBe(norm(resolved))
      }
      const pairs: any[] = []
      for (const bg of [
        'background',
        'card',
        'popover',
        'primary',
        'secondary',
        'muted',
        'accent',
        'destructive',
        'sidebar',
        'sidebar-primary',
        'sidebar-accent',
      ])
        pairs.push([bg === 'background' ? 'foreground' : bg + '-foreground', bg, 4.5])
      for (const role of tokens.roles) {
        for (const bg of ['background', 'card', role + '-soft']) {
          pairs.push([role + '-ink', bg, 4.5], [role, bg, 3])
        }
        pairs.push(['foreground', role + '-soft', 4.5], [role + '-foreground', role, 4.5])
      }
      for (const [fg, bg, min] of pairs) {
        const a = luminance(sample[fg]),
          b = luminance(sample[bg])
        const ratio = (Math.max(a, b) + 0.05) / (Math.min(a, b) + 0.05)
        contrasts.push({ theme, expression, fg, bg, ratio, min })
        expect.soft(ratio, oracle.tokens + ' ' + fg + ' on ' + bg).toBeGreaterThanOrEqual(min)
      }
    }
  await info.attach('rendered-tokens.json', {
    body: JSON.stringify(measured, null, 2),
    contentType: 'application/json',
  })
  await info.attach('contrast.json', {
    body: JSON.stringify(contrasts, null, 2),
    contentType: 'application/json',
  })
})

test('J160-04 built Client-facing entry loads only self-hosted fonts', async ({ page }, info) => {
  const fonts: string[] = []
  const external: string[] = []
  page.on('request', (r) => {
    if (r.resourceType() === 'font') fonts.push(r.url())
    if (
      /fonts\.googleapis|fonts\.gstatic/.test(r.url()) ||
      (r.resourceType() === 'font' &&
        new URL(r.url()).origin !== new URL(process.env.QA_URL!).origin)
    )
      external.push(r.url())
  })
  await page.goto('/auth')
  await expect(page.getByRole('heading', { level: 1 })).toBeVisible()
  await expect(async () => {
    await page.getByRole('button', { name: 'Sign In', exact: true }).click()
    await expect(page.getByRole('heading', { level: 1 })).toContainText(/welcome back|sign in/i, {
      timeout: 700,
    })
  }).toPass({ timeout: 30000 })
  await page.getByLabel('Email', { exact: true }).fill('qa160-synthetic@example.invalid')
  await expect(page.getByLabel('Email', { exact: true })).toHaveValue(
    'qa160-synthetic@example.invalid',
  )
  const family = await page
    .getByRole('heading', { level: 1 })
    .evaluate((el) => getComputedStyle(el).fontFamily)
  expect(family, oracle.fonts).toContain('IBM Plex Sans')
  expect(external, oracle.fonts).toEqual([])
  expect(fonts.length, oracle.fonts).toBeGreaterThan(0)
  await info.attach('font-network.json', {
    body: JSON.stringify({ fonts, external, family }),
    contentType: 'application/json',
  })
})

test('J160-05 keyboard, status roles, glyphs and axe', async ({ page }, info) => {
  page.setDefaultNavigationTimeout(180000)
  test.skip(process.env.QA_MODE === 'production', 'Development specimen only')
  expect((await page.goto('/dev/relay'))?.status(), oracle.specimen).toBe(200)
  await expect(page.getByRole('heading', { level: 1 }), oracle.specimen).toContainText(/Relay/i)
  await stableSpecimen(page, info)
  for (const state of states) {
    const labels = page.getByText(new RegExp('^' + state.word.replace('{n}', '[0-9]+') + '$'))
    expect
      .soft(await labels.count(), oracle.specimen + ' ' + state.word + ' in four panels')
      .toBeGreaterThanOrEqual(4)
    for (const label of await labels.all()) {
      const glyph = await label.evaluate((el) => {
        let container = el
        for (let i = 0; i < 3 && !container.getElementsByTagName('svg').length; i++) {
          if (!container.parentElement || (container.parentElement.textContent || '').length > 200)
            break
          container = container.parentElement
        }
        return Array.from(container.getElementsByTagName('svg')).map((svg) => ({
          hidden: svg.getAttribute('aria-hidden'),
          width: svg.getBoundingClientRect().width,
        }))
      })
      expect
        .soft(
          glyph.some((g) => g.hidden === 'true' && g.width > 0),
          oracle.states + ' ' + state.word,
        )
        .toBe(true)
    }
  }
  await page.getByRole('button', { name: 'Continue', exact: true }).first().click()
  await page.keyboard.press('Tab')
  await expect
    .soft(
      page.getByRole('button', { name: 'Save and finish later', exact: true }).first(),
      oracle.a11y,
    )
    .toBeFocused()
  await info.attach('roles.yml', {
    body: await page.getByRole('main').ariaSnapshot(),
    contentType: 'text/plain',
  })
  const alert = page
    .getByRole('alert')
    .filter({ has: page.getByRole('heading', { name: 'There is a problem', exact: true }) })
    .first()
  await expect.soft(alert, oracle.a11y).toHaveAttribute('tabindex', '-1')
  const errorLink = alert.getByRole('link').first()
  await errorLink.click()
  await expect
    .soft(page.getByRole('textbox', { name: 'Expiry day', exact: true }).first(), oracle.a11y)
    .toBeFocused()
  // axe is a diagnostic only: it does not arrange application state or perform UI actions.
  await page.addScriptTag({ path: process.env.QA_AXE! })
  const axe = await page.evaluate(
    async () =>
      await (window as any).axe.run(document, {
        runOnly: { type: 'tag', values: ['wcag2a', 'wcag2aa', 'wcag21a', 'wcag21aa', 'wcag22aa'] },
      }),
  )
  await info.attach('axe.json', {
    body: JSON.stringify(axe, null, 2),
    contentType: 'application/json',
  })
  expect.soft(axe.violations, oracle.a11y).toEqual([])
})

test('J160-06 reduced motion stops saving spinners and makes fades instant', async ({
  page,
}, info) => {
  test.skip(process.env.QA_MODE === 'production', 'Development specimen only')
  await page.emulateMedia({ reducedMotion: 'reduce' })
  expect((await page.goto('/dev/relay'))?.status(), oracle.specimen).toBe(200)
  await expect(page.getByRole('heading', { level: 1 }), oracle.specimen).toContainText(/Relay/i)
  const statuses = page.getByRole('status').filter({ hasText: /Saving/ })
  expect(await statuses.count(), oracle.motion).toBeGreaterThanOrEqual(4)
  const measured = await statuses.evaluateAll((els) =>
    els.map((el) => ({
      word: el.textContent,
      animations: Array.from(el.getElementsByTagName('svg')).map((svg) => ({
        name: getComputedStyle(svg).animationName,
        duration: getComputedStyle(svg).animationDuration,
        play: getComputedStyle(svg).animationPlayState,
      })),
    })),
  )
  for (const item of measured)
    expect
      .soft(
        item.animations.every(
          (a) => a.name === 'none' || parseFloat(a.duration) === 0 || a.play === 'paused',
        ),
        oracle.motion,
      )
      .toBe(true)
  const buttons = page.getByRole('button', { name: /Continue|Save|Primary/i })
  const fades = await buttons.evaluateAll((els) =>
    els.map((el) => ({ word: el.textContent, duration: getComputedStyle(el).transitionDuration })),
  )
  for (const item of fades)
    expect
      .soft(
        item.duration.split(',').every((d) => parseFloat(d) === 0),
        oracle.motion,
      )
      .toBe(true)
  await info.attach('motion.json', {
    body: JSON.stringify({ measured, fades }),
    contentType: 'application/json',
  })
})

for (const persona of ['admin', 'client'])
  test(
    'J160-07 legacy ' + persona + ' stays usable in light browser theme',
    async ({ page }, info) => {
      test.skip(!process.env.QA_ACCOUNTS, 'Synthetic account setup is required')
      const accounts = JSON.parse(await fs.readFile(process.env.QA_ACCOUNTS!, 'utf8'))
      const account = accounts[info.project.name][persona]
      await page.goto('/auth')
      await expect(async () => {
        await page.getByRole('button', { name: 'Sign In', exact: true }).click()
        await expect(page.getByRole('heading', { level: 1 })).toContainText(
          /welcome back|sign in/i,
          { timeout: 700 },
        )
      }).toPass({ timeout: 30000 })
      await page.getByLabel('Email', { exact: true }).fill(account.email)
      await page.getByLabel('Password', { exact: true }).fill(account.password)
      await page.getByRole('button', { name: 'Sign In', exact: true }).last().click()
      await expect(
        page
          .getByRole('button', { name: /sign out|log out/i })
          .or(page.getByRole('link', { name: /sign out|log out/i })),
      ).toBeVisible()
      if (persona === 'admin') {
        await page.goto('/admin/audit-trail')
        await expect(page.getByRole('heading', { name: /audit trail/i }).first()).toBeVisible()
        await info.attach('audit-page.yml', {
          body: await page.getByRole('main').ariaSnapshot(),
          contentType: 'text/plain',
        })
        const rows = page.getByRole('row')
        expect
          .soft(await rows.count(), 'Signed-in audit hover spot-check needs a populated table')
          .toBeGreaterThan(1)
        if ((await rows.count()) > 1) {
          const row = rows.nth(1)
          await row.hover()
          await info.attach('audit-hover.json', {
            body: JSON.stringify(
              await row.evaluate((el) => ({
                color: getComputedStyle(el).color,
                background: getComputedStyle(el).backgroundColor,
                text: el.textContent,
              })),
            ),
            contentType: 'application/json',
          })
        }
      } else {
        await page.goto('/')
        await expect(page.getByRole('heading').first()).toBeVisible()
        await info.attach('client-page.yml', {
          body: await page.getByRole('main').ariaSnapshot(),
          contentType: 'text/plain',
        })
      }
    },
  )

test('J160-08 shared controls accept keyboard and touch input in four panels', async ({ page }) => {
  test.skip(process.env.QA_MODE === 'production', 'Development specimen only')
  expect((await page.goto('/dev/relay'))?.status(), oracle.specimen).toBe(200)
  await expect(page.getByRole('heading', { level: 1 }), oracle.specimen).toContainText(/Relay/i)
  const readyCheck = page
    .getByRole('checkbox', { name: 'I have checked these details', exact: true })
    .first()
  await expect(async () => {
    await (test.info().project.name === 'mobile' ? readyCheck.tap() : readyCheck.click())
    await expect(readyCheck).toBeChecked({ timeout: 700 })
  }).toPass({ timeout: 30000 })
  await (test.info().project.name === 'mobile' ? readyCheck.tap() : readyCheck.click())
  await expect(readyCheck).not.toBeChecked()
  const fields = page.getByRole('textbox', { name: 'Name', exact: true })
  expect(await fields.count(), oracle.specimen).toBe(4)
  for (let i = 0; i < 4; i++) {
    const field = fields.nth(i)
    await field.fill('Zoë Nguyễn 李')
    await expect(field, oracle.a11y).toHaveValue('Zoë Nguyễn 李')
    const check = page
      .getByRole('checkbox', { name: 'I have checked these details', exact: true })
      .nth(i)
    await (test.info().project.name === 'mobile' ? check.tap() : check.click())
    await expect(check, oracle.a11y).toBeChecked()
    await (test.info().project.name === 'mobile' ? check.tap() : check.click())
    await expect(check, oracle.a11y).not.toBeChecked()
    const radio = page.getByRole('radio', { name: 'Second choice', exact: true }).nth(i)
    await (test.info().project.name === 'mobile' ? radio.tap() : radio.click())
    await expect(radio, oracle.a11y).toBeChecked()
    const native = page.getByRole('combobox', { name: 'Native choice', exact: true }).nth(i)
    await native.selectOption({ label: 'Second option' })
    await expect(native, oracle.a11y).toHaveValue(/.+/)
    const choice = page.getByRole('combobox', { name: 'Choice', exact: true }).nth(i)
    await choice.click()
    await page.keyboard.press('ArrowDown')
    await expect(page.getByRole('option').first(), oracle.a11y).toBeVisible()
    await page.keyboard.press('Enter')
  }
})

test('J160-09 actual rendered state text meets AA on its painted background', async ({
  page,
}, info) => {
  test.skip(process.env.QA_MODE === 'production', 'Development specimen only')
  expect((await page.goto('/dev/relay'))?.status(), oracle.specimen).toBe(200)
  await expect(page.getByRole('heading', { level: 1 }), oracle.specimen).toContainText(/Relay/i)
  const rows: any[] = []
  for (const state of tokens.states) {
    const labels = page.getByText(new RegExp('^' + state.word.replace('{n}', '[0-9]+') + '$'))
    expect(await labels.count(), oracle.states).toBeGreaterThanOrEqual(4)
    rows.push(
      ...(await labels.evaluateAll((els) =>
        els.map((el) => {
          const layers = []
          let node: Element | null = el
          while (node) {
            const s = getComputedStyle(node)
            layers.push({ background: s.backgroundColor, opacity: s.opacity })
            node = node.parentElement
          }
          return { word: el.textContent, color: getComputedStyle(el).color, layers }
        }),
      )),
    )
  }
  const parse = (s: string) => {
    const n = s.match(/[\d.]+/g)!.map(Number)
    return s.startsWith('color(')
      ? [n[0] * 255, n[1] * 255, n[2] * 255, n[3] ?? 1]
      : [n[0], n[1], n[2], n[3] ?? 1]
  }
  const lum = (rgb: number[]) => {
    const v = rgb
      .slice(0, 3)
      .map((n) => n / 255)
      .map((n) => (n <= 0.04045 ? n / 12.92 : ((n + 0.055) / 1.055) ** 2.4))
    return v[0] * 0.2126 + v[1] * 0.7152 + v[2] * 0.0722
  }
  for (const row of rows) {
    let bg = [255, 255, 255]
    for (const layer of [...row.layers].reverse()) {
      const c = parse(layer.background)
      bg = bg.map((v, i) => c[i] * c[3] + v * (1 - c[3]))
    }
    const fg = parse(row.color)
    const a = lum(fg),
      b = lum(bg)
    row.ratio = (Math.max(a, b) + 0.05) / (Math.min(a, b) + 0.05)
    expect.soft(row.ratio, oracle.tokens + ' ' + row.word).toBeGreaterThanOrEqual(4.5)
  }
  await info.attach('painted-state-contrast.json', {
    body: JSON.stringify(rows, null, 2),
    contentType: 'application/json',
  })
})
