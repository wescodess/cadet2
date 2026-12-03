import fs from 'node:fs/promises'
import path from 'node:path'
import { execFileSync } from 'node:child_process'

const [root, runtime] = process.argv.slice(2).map((s) => path.resolve(s))
const accounts = JSON.parse(await fs.readFile(path.join(runtime, 'accounts.json'), 'utf8'))
const grants = []
// #74's reviewed-admin fixture shape and binding, applied to both #190 artifacts.
for (const group of Object.values(accounts)) {
  const account = group.reviewed
  const jwt = JSON.parse(Buffer.from(account.token.split('.')[1], 'base64url'))
  if (jwt.sub !== account.userId) throw Error('Session/JWT setup mismatch')
  grants.push({
    userId: account.userId,
    email: account.email,
    createdAt: Date.now(),
    grantedByUserId: 'qa74-isolated-operator',
    subjectBinding: {
      issuer: jwt.iss,
      reviewedAt: Date.now() - 1000,
      operatorEvidence: 'qa74-synthetic-operator-review',
    },
  })
}
const file = path.join(runtime, 'rag_admins-import.json')
await fs.writeFile(file, JSON.stringify(grants), { mode: 0o600 })
execFileSync(
  process.execPath,
  [
    path.join(root, 'node_modules/convex/bin/main.js'),
    'import',
    '--table',
    'rag_admins',
    '--replace',
    '--yes',
    file,
    '--env-file',
    path.join(runtime, 'self-hosted.env'),
  ],
  { cwd: runtime, stdio: 'inherit' },
)
console.log(`Installed ${grants.length} operator-reviewed synthetic grants using the #74 fixture`)
