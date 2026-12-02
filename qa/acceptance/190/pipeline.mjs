import fs from 'node:fs/promises'
import path from 'node:path'
import os from 'node:os'
import { spawn } from 'node:child_process'

const qa = path.dirname(new URL(import.meta.url).pathname)
const runtime = process.env.QA_RUNTIME_DIR
const evidence = process.env.QA_EVIDENCE
const root = JSON.parse(await fs.readFile(path.join(runtime, 'ready.json'), 'utf8')).root
await fs.mkdir(evidence, { recursive: true })
const stages = []
async function run(name, args, extra = {}) {
  while (os.loadavg()[0] > 15) {
    console.log(`Holding ${name}: load1 > 15`)
    await new Promise((resolve) => setTimeout(resolve, 60000))
  }
  const logfile = await fs.open(path.join(evidence, `${name}.log`), 'w')
  const child = spawn(process.execPath, args, {
    cwd: process.cwd(),
    env: { ...process.env, ...extra },
    stdio: ['ignore', logfile.fd, logfile.fd],
  })
  const result = await new Promise((resolve, reject) => {
    child.on('error', reject)
    child.on('exit', (code, signal) => resolve({ code, signal }))
  })
  await logfile.close()
  stages.push({ name, ...result })
  await fs.writeFile(path.join(evidence, 'stages.json'), JSON.stringify(stages, null, 2))
  console.log(`${name}: ${JSON.stringify(result)}`)
  return result.code
}
if (await run('accounts', [path.join(qa, 'accounts.mjs')])) process.exit(2)
if (await run('fixtures', [path.join(qa, 'fixtures.mjs'), root, runtime])) process.exit(2)
const matrix = await run('matrix', [path.join(qa, 'matrix.mjs')])
const ui = await run(
  'ui',
  [
    path.join(process.cwd(), 'node_modules/@playwright/test/cli.js'),
    'test',
    '-c',
    path.join(qa, 'playwright.config.ts'),
  ],
  { QA_EVIDENCE: path.join(evidence, 'ui') },
)
process.exitCode = matrix || ui ? 1 : 0
