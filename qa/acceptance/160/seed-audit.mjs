import fs from 'node:fs/promises'
import { execFileSync } from 'node:child_process'
const [root, runtime] = process.argv.slice(2)
const accounts = JSON.parse(await fs.readFile(runtime + '/accounts.json', 'utf8'))
const cli = root + '/node_modules/convex/bin/main.js'
function run(args) {
  return execFileSync(
    process.execPath,
    [cli, ...args, '--env-file', runtime + '/self-hosted.env'],
    {
      cwd: root,
      encoding: 'utf8',
    },
  )
}
async function install(table, rows) {
  const file = runtime + '/' + table + '.json'
  await fs.writeFile(file, JSON.stringify(rows), { mode: 0o600 })
  run(['import', '--table', table, '--replace', '--yes', file])
}
// Same isolated operator import and historical backfill seams as accept 74.
await install('sources', [
  {
    type: 'website',
    status: 'approved',
    name: 'QA160 synthetic audit source',
    tenantId: 'default',
    tags: ['qa160'],
    createdByUserId: accounts.desktop.admin.userId,
    lastConfigUpdatedAt: Date.now(),
    schedule: { frequency: 'manual' },
    crawlConfig: {
      seedUrls: ['https://example.invalid'],
      allowedDomains: ['example.invalid'],
      maxPagesPerRun: 1,
      maxDepth: 0,
    },
    enabled: false,
  },
])
const sources = JSON.parse(run(['data', 'sources', '--format', 'json']))
await install(
  'approval_audit_log',
  Array.from({ length: 120 }, (_, i) => ({
    sourceId: sources[0]._id,
    actorUserId: accounts.desktop.admin.userId,
    action: 'approve',
    timestamp: Date.now() - i * 1000,
    note: 'Synthetic reviewed approval ' + i,
  })),
)
await install(
  'auditLog',
  Array.from({ length: 120 }, (_, i) => ({
    actorId: accounts.desktop.admin.userId,
    actorEmail: accounts.desktop.admin.email,
    actorRole: 'admin',
    actionType: 'PATHWAY_UPDATED',
    entityType: 'PATHWAY',
    entityId: 'qa160-' + i,
    entityLabel: 'Synthetic pathway ' + i,
    changeContext: { before: null, after: { label: 'Synthetic' } },
    timestamp: Date.now() - i * 1000,
  })),
)
for (const table of ['approval', 'deletion']) {
  let done = false
  for (let n = 0; !done && n < 100; n++)
    done = JSON.parse(run(['run', 'ragSourceAudit:backfillEvents', JSON.stringify({ table })])).done
  if (!done) throw Error('Backfill did not complete')
}
console.log('Synthetic audit fixture ready')
