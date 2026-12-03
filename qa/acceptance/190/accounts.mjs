import { provisionAccounts } from '../support/accounts.mjs'

await provisionAccounts({
  prefix: 'qa190',
  label: 'QA190',
  projects: ['probes', 'desktop', 'mobile'],
  personas: () => ['client', 'reviewed'],
})
