import { acceptanceConfig } from '../support/playwright-config'

const mode = process.env.QA_MODE
if (mode !== 'dev' && mode !== 'production') throw new Error('Set QA_MODE to dev or production')
const journeys = mode === 'dev' ? /J160-(?:01|03|05|06|08|09|10|11)/ : /J160-(?:02|04|07|12)/
export default acceptanceConfig({
  testMatch: /(?:journeys|rerun)\.spec\.ts/,
  timeout: 180000,
  grep: journeys,
  mobileGrepInvert: /J160-11/,
})
