import { test as base, expect, type Page, type Request } from '@playwright/test'
import fs from 'node:fs'
import path from 'node:path'
import os from 'node:os'
import { z } from 'zod'
import { oracle } from './oracles.mjs'

const runtime = z.string().min(1).parse(process.env.QA_RUNTIME_DIR)
const accountSchema = z.object({ email: z.string(), password: z.string(), userId: z.string() })
const visits = new WeakMap<Page, number>()
async function visit(page: Page, url: string) {
  visits.set(page, Date.now())
  return page.goto(url)
}
function retiredRequest(request: Request, page: Page) {
  const p = new URL(request.url()).pathname
  return (
    request.method() === 'GET' &&
    ((request.resourceType() === 'script' && /^\/_nuxt\/[^/]+\.js$/.test(p)) ||
      p === '/api/auth/get-session') &&
    request.timing().startTime > 0 &&
    request.timing().startTime < (visits.get(page) ?? 0)
  )
}
const test = base.extend<{ observed: undefined }>({
  observed: [
    async ({ page }, use, info) => {
      while ((os.loadavg()[0] ?? 0) > 15) {
        info.setTimeout(info.timeout + 65000)
        await new Promise((resolve) => setTimeout(resolve, 60000))
      }
      const errors: string[] = []
      const network: { path: string; status: number }[] = []
      const cancellations: {
        path: string
        reason: string
        requestStart: number
        navigationStart: number
      }[] = []
      const allowsRetiredScripts = ['J190-03', 'J190-04'].some((name) =>
        info.title.startsWith(name),
      )
      page.on('pageerror', (e) => errors.push(`pageerror: ${e.message}`))
      page.on('console', (m) => {
        if (
          m.type() === 'error' &&
          !/^Failed to load resource: the server responded with a status of (?:401|403|404)\b/.test(
            m.text(),
          )
        )
          errors.push(`console: ${m.text()}`)
      })
      page.on('requestfailed', (r) => {
        const p = new URL(r.url()).pathname
        // These journeys replace error documents while their module loads can still be pending.
        if (
          allowsRetiredScripts &&
          r.failure()?.errorText === 'net::ERR_ABORTED' &&
          retiredRequest(r, page)
        ) {
          cancellations.push({
            path: p,
            reason: 'request initiated before a later explicit document navigation',
            requestStart: r.timing().startTime,
            navigationStart: visits.get(page) ?? 0,
          })
          return
        }
        if (
          r.failure()?.errorText === 'net::ERR_ABORTED' &&
          (r.isNavigationRequest() ||
            (r.method() === 'GET' &&
              (p === '/api/auth/convex/token' ||
                p === '/api/admin/access' ||
                p.startsWith('/_nuxt/builds/'))))
        )
          return
        errors.push(`requestfailed: ${r.method()} ${p} ${r.failure()?.errorText ?? ''}`)
      })
      page.on('response', (r) => {
        if (r.status() < 400) return
        const p = new URL(r.url()).pathname
        network.push({ path: p, status: r.status() })
        const expected =
          (r.status() === 404 && p.includes('qa190-')) ||
          ([401, 403].includes(r.status()) && p === '/api/admin/access')
        if (!expected) errors.push(`unexpected HTTP ${String(r.status())}: ${p}`)
      })
      await use(undefined)
      await info.attach('browser-observer.json', {
        body: JSON.stringify({ errors, network, cancellations }, null, 2),
        contentType: 'application/json',
      })
      // REAL-USER.md: "console error ... unhandled exception ... request that fails unexpectedly" fails the journey.
      expect.soft(errors).toEqual([])
    },
    { auto: true },
  ],
})

function account(project: string, persona: string) {
  const accounts = z
    .record(z.record(accountSchema))
    .parse(JSON.parse(fs.readFileSync(path.join(runtime, 'accounts.json'), 'utf8')))
  const value = accounts[project]?.[persona]
  if (!value) throw new Error(`Missing ${project}/${persona} account fixture`)
  return value
}
async function signIn(page: Page, project: string, persona: string) {
  const a = account(project, persona)
  await visit(page, '/auth')
  await expect(async () => {
    await page.getByRole('button', { name: 'Sign In', exact: true }).click()
    await expect(page.getByRole('heading', { level: 1 })).toHaveText(/welcome back|sign in/i, {
      timeout: 700,
    })
  }).toPass({ timeout: 30000 })
  await page.getByLabel('Email', { exact: true }).fill(a.email)
  await page.getByLabel('Password', { exact: true }).fill(a.password)
  await page
    .getByRole('button', { name: /^(?:sign in|login|log in)$/i })
    .last()
    .click()
  await expect(
    page
      .getByRole('button', { name: /sign out|log out/i })
      .or(page.getByRole('link', { name: /sign out|log out/i })),
  ).toBeVisible({ timeout: 30000 })
  await homeReady(page)
  return a
}
async function homeReady(page: Page) {
  await expect(page).toHaveURL(new URL('/', process.env.QA_URL).href)
  await expect(page.getByRole('heading', { name: 'cadet2', exact: true })).toBeVisible()
}

test('J190-03 Client mistypes page and API URLs; browser cache and history stay private', async ({
  page,
  context,
}, info) => {
  const a = await signIn(page, info.project.name, 'client')
  const cdp = await context.newCDPSession(page)
  await cdp.send('Network.enable')
  await cdp.send('Page.enable')
  const cachedRequests: string[] = []
  const documents: {
    url: string
    status: number
    fromDiskCache: boolean
    fromServiceWorker: boolean
    headers: Record<string, string>
  }[] = []
  const bfcache: unknown[] = []
  const requestPaths = new Map<string, string>()
  cdp.on('Network.requestWillBeSent', (e) =>
    requestPaths.set(e.requestId, new URL(e.request.url).pathname),
  )
  cdp.on('Network.requestServedFromCache', (e) => {
    if (requestPaths.get(e.requestId)?.includes('qa190-'))
      cachedRequests.push(requestPaths.get(e.requestId) ?? '')
  })
  cdp.on('Network.responseReceived', (e) => {
    if (e.type === 'Document')
      documents.push({
        url: e.response.url,
        status: e.response.status,
        fromDiskCache: e.response.fromDiskCache || false,
        fromServiceWorker: e.response.fromServiceWorker || false,
        headers: e.response.headers,
      })
  })
  cdp.on('Page.backForwardCacheNotUsed', (e) => bfcache.push(e))
  const pagePath = '/qa190-client-mistyped-page'
  const response = await visit(page, pagePath)
  // #190 page scope allows the caller's own hydrated session under no-store.
  expect.soft(response?.status(), oracle.page).toBe(404)
  expect.soft(response?.headers()['content-type'], oracle.page).toContain('text/html')
  expect.soft(response?.headers()['cache-control'], oracle.cache).toBe('private, no-store')
  await expect(page.getByRole('heading', { name: '404', exact: true }), oracle.page).toBeVisible()
  await expect(page.getByText(/page not found/i).first(), oracle.page).toBeVisible()
  await page.screenshot({ path: info.outputPath('styled-client-page-error.png') })
  await visit(page, '/')
  await homeReady(page)
  const back = await page.goBack()
  await expect(page.getByRole('heading', { name: '404', exact: true })).toBeVisible()
  const historyBackUrl = page.url()
  await page.screenshot({ path: info.outputPath('history-back.png') })
  if (back && back.status() >= 400)
    expect.soft(back.headers()['cache-control'], oracle.history).toBe('private, no-store')
  const forward = await page.goForward()
  await homeReady(page)
  const historyForwardUrl = page.url()
  if (forward && forward.status() >= 400)
    expect.soft(forward.headers()['cache-control'], oracle.history).toBe('private, no-store')
  const again = await visit(page, pagePath)
  expect.soft(again?.headers()['cache-control'], oracle.cache).toBe('private, no-store')
  await expect(page.getByRole('heading', { name: '404', exact: true })).toBeVisible()
  const api = await visit(page, '/api/qa190-client-mistyped-api')
  expect.soft(api?.status(), oracle.api).toBe(404)
  expect.soft(api?.headers()['cache-control'], oracle.cache).toBe('private, no-store')
  expect.soft(api?.headers()['content-type'], oracle.api).toContain('application/json')
  if (!api) throw new Error('Missing API document response')
  const body = await api.text()
  for (const marker of ['__NUXT_DATA__', '$sauth', a.userId, a.email])
    expect.soft(body, oracle.api).not.toContain(marker)
  await page.screenshot({ path: info.outputPath('json-client-api-error.png') })
  expect.soft(cachedRequests, oracle.history).toEqual([])
  await info.attach('browser-cache-and-history.json', {
    body: JSON.stringify(
      {
        documents,
        cachedRequests,
        bfcache,
        historyBackProducedResponse: !!back,
        historyBackUrl,
        historyForwardUrl,
      },
      null,
      2,
    ),
    contentType: 'application/json',
  })
  expect
    .soft(
      documents.filter((d) => d.url.includes('qa190-') && (d.fromDiskCache || d.fromServiceWorker)),
      oracle.history,
    )
    .toEqual([])
  await expect.soft(page.getByText(/"statusCode"\s*:\s*404/).first(), oracle.api).toBeVisible()
})

test('J190-04 Reviewed admin private namespaces and unregistered API errors', async ({
  page,
}, info) => {
  const a = await signIn(page, info.project.name, 'reviewed')
  await visit(page, '/admin/pathways')
  await expect(page.getByRole('heading', { name: 'Pathway inventory', exact: true })).toBeVisible()
  const responses = []
  for (const target of [
    '/admin/qa190-admin-mistyped-page',
    '/ai-search/qa190-admin-mistyped-page',
  ]) {
    const response = await visit(page, target)
    expect.soft(response?.status(), oracle.admin).toBe(404)
    expect.soft(response?.headers()['cache-control'], oracle.admin).toBe('private, no-store')
    expect.soft(response?.headers()['content-type'], oracle.page).toContain('text/html')
    await expect(page.getByRole('heading', { name: '404', exact: true })).toBeVisible()
    responses.push({ target, status: response?.status(), headers: response?.headers() })
    await page.screenshot({
      path: info.outputPath(`${target.startsWith('/admin') ? 'admin' : 'ai-search'}-error.png`),
    })
  }
  const response = await visit(page, '/api/admin/qa190-admin-mistyped-api')
  expect.soft(response?.status(), oracle.api).toBe(404)
  expect.soft(response?.headers()['cache-control'], oracle.cache).toBe('private, no-store')
  expect.soft(response?.headers()['content-type'], oracle.api).toContain('application/json')
  if (!response) throw new Error('Missing administrator API document response')
  const body = await response.text()
  for (const marker of ['__NUXT_DATA__', '$sauth', a.userId, a.email])
    expect.soft(body, oracle.api).not.toContain(marker)
  await page.screenshot({ path: info.outputPath('admin-api-error.png') })
  await info.attach('admin-private-documents.json', {
    body: JSON.stringify(responses, null, 2),
    contentType: 'application/json',
  })
  await expect.soft(page.getByText(/"statusCode"\s*:\s*404/).first(), oracle.api).toBeVisible()
})
