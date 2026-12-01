import fs from 'node:fs/promises'
import { spawnSync } from 'node:child_process'
const accounts = JSON.parse(await fs.readFile(process.argv[2], 'utf8'))
const admins = Object.values(accounts).map((g) => g.admin)
const grants = process.argv[2] + '.grants.json'
await fs.writeFile(
  grants,
  JSON.stringify(
    admins.map((a) => ({
      userId: a.userId,
      email: a.email,
      createdAt: Date.now(),
      grantedByUserId: 'qa160-local-operator',
    })),
  ),
  { mode: 0o600 },
)
const result = spawnSync(
  'node',
  [
    process.argv[3] + '/node_modules/convex/bin/main.js',
    'import',
    '--table',
    'rag_admins',
    '--replace',
    '--yes',
    grants,
    '--env-file',
    process.argv[4],
  ],
  { cwd: process.argv[3], stdio: 'inherit' },
)
if (result.error) throw result.error
process.exitCode = typeof result.status === 'number' ? result.status : 1
