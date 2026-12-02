// Operator-only local bootstrap. No deployed route or app code is changed.
import { PGlite } from '@electric-sql/pglite'
import { drizzle } from 'drizzle-orm/pglite'
import { pushSchema } from 'drizzle-kit/api'
import fs from 'node:fs/promises'
import path from 'node:path'
import { pathToFileURL } from 'node:url'
const root = path.resolve(process.argv[2])
const schema = await import(pathToFileURL(path.join(root, '.nuxt/hub/db/schema.mjs')).href)
const dbDir = path.resolve(root, process.env.QA_DB_DIR)
await fs.mkdir(path.dirname(dbDir), { recursive: true })
const client = new PGlite(dbDir)
try {
  const plan = await pushSchema(schema, drizzle(client))
  if (plan.hasDataLoss) throw Error('Refuse destructive initialization')
  await plan.apply()
  if (process.env.QA_AUDIT_FIXTURE === '1') {
    for (const migration of ['0006_governance_audit_log.sql', '0007_bounded_governance_audit.sql'])
      await client.exec(
        await fs.readFile(path.join(root, 'server/db/migrations/postgresql', migration), 'utf8'),
      )
    for (let i = 0; i < 120; i++)
      await client.query(
        'INSERT INTO governance_audit_log (event_id, actor_id, actor_email, actor_role, action_type, entity_type, entity_id, entity_label, timestamp_ms, change_summary) VALUES ($1,$2,$3,$4,$5,$6,$7,$8,$9,$10) ON CONFLICT DO NOTHING',
        [
          'qa160-' + i,
          'qa160-local-operator',
          'qa160@example.invalid',
          'admin',
          'PATHWAY_UPDATED',
          'PATHWAY',
          'synthetic-' + i,
          'Synthetic pathway ' + i,
          Date.now() - i * 1000,
          'Synthetic operator fixture',
        ],
      )
  }
  // Auth schema is generated; these historical domain tables live in SQL migrations.
  for (const [table, name] of [
    ['intake_draft', '0001_guided_intake_draft.sql'],
    ['recommendation_profiles', '0002_recommendation_profiles.sql'],
  ]) {
    const existing = await client.query('select to_regclass($1) as value', [table])
    if (!existing.rows[0].value)
      await client.exec(
        await fs.readFile(path.join(root, 'server/db/migrations/postgresql', name), 'utf8'),
      )
  }
  const sourceColumn = await client.query(
    "select 1 from information_schema.columns where table_name='intake_draft' and column_name='sourceRunId'",
  )
  if (!sourceColumn.rows.length)
    await client.exec(
      await fs.readFile(
        path.join(root, 'server/db/migrations/postgresql/0003_intake_draft_source_run.sql'),
        'utf8',
      ),
    )
  console.log(
    JSON.stringify({
      dbDir,
      statements: plan.statementsToExecute.length,
      tables: (
        await client.query(
          "select tablename from pg_tables where schemaname='public' order by tablename",
        )
      ).rows,
    }),
  )
} finally {
  await client.close()
}
