import { defineConfig, type PlaywrightTestConfig } from '@playwright/test'
import path from 'node:path'
export function acceptanceConfig({
  testMatch = /journeys\.spec\.ts/,
  timeout = 240000,
  grep,
  mobileGrepInvert,
}: {
  testMatch?: RegExp
  timeout?: number
  grep?: RegExp
  mobileGrepInvert?: RegExp
} = {}): PlaywrightTestConfig {
  const evidence = process.env.QA_EVIDENCE
  if (!evidence || !process.env.QA_URL) throw new Error('Set QA_EVIDENCE and QA_URL')
  return defineConfig({
    testDir: '.',
    testMatch,
    grep,
    workers: 1,
    fullyParallel: false,
    retries: 0,
    timeout,
    expect: { timeout: 15000 },
    outputDir: path.join(evidence, 'artifacts'),
    reporter: [['line'], ['json', { outputFile: path.join(evidence, 'results.json') }]],
    use: {
      baseURL: process.env.QA_URL,
      browserName: 'chromium',
      colorScheme: 'light',
      trace: 'on',
      video: 'on',
      screenshot: 'on',
      actionTimeout: 15000,
      navigationTimeout: 30000,
    },
    projects: [
      { name: 'desktop', use: { viewport: { width: 1440, height: 900 } } },
      {
        name: 'mobile',
        grepInvert: mobileGrepInvert,
        use: { viewport: { width: 390, height: 844 }, isMobile: true, hasTouch: true },
      },
    ],
  })
}
