import { defineConfig } from '@playwright/test'
import { acceptanceConfig } from '../support/playwright-config'

export default defineConfig({
  ...acceptanceConfig({ timeout: 180000 }),
  testDir: '.',
  testMatch: /journeys\.spec\.ts/,
})
