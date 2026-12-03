import { provisionAccounts } from '../support/accounts.mjs'

const corePersonas = [
  'client',
  'legacy',
  'wrongIssuer',
  'future',
  'missingEvidence',
  'tokenIdentifier',
  'emailOnly',
  'reviewed',
]
await provisionAccounts({
  prefix: 'qa74',
  label: 'QA',
  projects: ['desktop', 'mobile', 'probes'],
  mobileProbes: true,
  personas: (project) =>
    project === 'probes'
      ? corePersonas
      : [...corePersonas, 'private', 'freeze', 'offClient', 'offAdmin', 'diagnostics'],
})
