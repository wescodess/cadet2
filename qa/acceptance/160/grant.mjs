import fs from 'node:fs/promises'
import { spawnSync } from 'node:child_process'
const accounts = JSON.parse(await fs.readFile(process.argv[2], 'utf8'))
const admins = Object.values(accounts).flatMap(({ admin, audit }) => [admin, audit])
for (const a of admins) {
  const jwt = JSON.parse(Buffer.from(a.token.split('.')[1], 'base64url'))
  if (jwt.sub !== a.userId) throw Error('Session/JWT setup mismatch')
}
const grants = process.argv[2] + '.grants.json'
await fs.writeFile(
  grants,
  JSON.stringify(
    admins.map((a) => ({
      userId: a.userId,
      email: a.email,
      createdAt: Date.now(),
      grantedByUserId: 'qa160-local-operator',
      subjectBinding: {
        issuer: JSON.parse(Buffer.from(a.token.split('.')[1], 'base64url')).iss,
        reviewedAt: Date.now() - 1000,
        operatorEvidence: 'qa160-synthetic-operator-review',
      },
    })),
  ),
  { mode: 0o600 },
)
const result = spawnSync(
  process.execPath,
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
