import pg from "pg";

/** Exact row counts per public table, so a restore can be checked. */
export async function tableCounts(connectionString) {
  const client = new pg.Client({ connectionString });
  await client.connect();
  try {
    const { rows } = await client.query(
      `SELECT tablename FROM pg_tables WHERE schemaname = 'public' ORDER BY tablename`,
    );
    const counts = {};
    for (const { tablename } of rows) {
      const r = await client.query(`SELECT count(*)::int AS n FROM public."${tablename}"`);
      counts[tablename] = r.rows[0].n;
    }
    const m = await client.query(
      `SELECT count(*)::int AS n, max(migration_name) AS last FROM public._prisma_migrations WHERE finished_at IS NOT NULL`,
    );
    return { counts, migrations: m.rows[0] };
  } finally {
    await client.end();
  }
}
