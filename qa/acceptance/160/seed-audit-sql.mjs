export async function seedAuditSql(database) {
  for (let i = 0; i < 120; i++)
    await database.query(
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
