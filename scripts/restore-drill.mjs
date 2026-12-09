#!/usr/bin/env node
/**
 * Restore drill (NFR-3.2: restore tested every 3 months). Restores a backup
 * made by backup-db.mjs into an EMPTY database and checks it against the
 * backup's manifest: same tables, same row counts, same migrations.
 *
 *   RESTORE_DATABASE_URL=postgresql://... node scripts/restore-drill.mjs [backups/acl-....dump]
 *
 * With no file it uses the newest dump in BACKUP_DIR (./backups). Never point
 * RESTORE_DATABASE_URL at production: the drill refuses a database that
 * already has tables. PG_BIN is the folder holding pg_restore if not on PATH.
 * Exits 1 if anything differs.
 */
import { spawn } from "node:child_process";
import { readdir, readFile } from "node:fs/promises";
import { join } from "node:path";
import pg from "pg";
import { tableCounts } from "./backup-db-counts.mjs";

const env = process.env;
const target = env.RESTORE_DATABASE_URL;
const dir = env.BACKUP_DIR || "backups";
const bin = (name) => (env.PG_BIN ? join(env.PG_BIN, name) : name);

function fail(msg) {
  console.error(`[restore-drill] FAILED: ${msg}`);
  process.exit(1);
}

function run(cmd, args) {
  return new Promise((resolve, reject) => {
    const p = spawn(cmd, args, { stdio: ["ignore", "inherit", "inherit"] });
    p.on("error", reject);
    p.on("exit", (code) => (code === 0 ? resolve() : reject(new Error(`${cmd} exited ${code}`))));
  });
}

async function main() {
  if (!target) fail("Set RESTORE_DATABASE_URL to an empty scratch database.");
  let dump = process.argv[2];
  if (!dump) {
    const dumps = (await readdir(dir)).filter((n) => /^acl-.*\.dump$/.test(n)).sort();
    if (!dumps.length) fail(`No dumps in ${dir}`);
    dump = join(dir, dumps.at(-1));
  }
  const manifest = JSON.parse(await readFile(dump.replace(/\.dump$/, ".json"), "utf8"));

  const client = new pg.Client({ connectionString: target });
  await client.connect();
  const existing = await client.query(
    `SELECT count(*)::int AS n FROM pg_tables WHERE schemaname = 'public'`,
  );
  await client.end();
  if (existing.rows[0].n > 0) fail("The target database already has tables. Use an empty one.");

  const t0 = Date.now();
  await run(bin("pg_restore"), [
    "--no-owner",
    "--no-privileges",
    "--exit-on-error",
    `--dbname=${target}`,
    dump,
  ]);
  const seconds = ((Date.now() - t0) / 1000).toFixed(1);
  const restored = await tableCounts(target);

  const problems = [];
  for (const [table, n] of Object.entries(manifest.counts))
    if (restored.counts[table] !== n)
      problems.push(`${table}: backup ${n}, restored ${restored.counts[table] ?? "missing"}`);
  for (const table of Object.keys(restored.counts))
    if (!(table in manifest.counts)) problems.push(`${table}: not in the backup manifest`);
  if (
    restored.migrations.n !== manifest.migrations.n ||
    restored.migrations.last !== manifest.migrations.last
  )
    problems.push(
      `migrations: backup ${manifest.migrations.n} (${manifest.migrations.last}), restored ${restored.migrations.n} (${restored.migrations.last})`,
    );

  const rows = Object.values(restored.counts).reduce((a, b) => a + b, 0);
  console.log(
    `[restore-drill] ${dump} (made ${manifest.createdAt}) restored in ${seconds}s: ` +
      `${Object.keys(restored.counts).length} tables, ${rows} rows, ${restored.migrations.n} migrations.`,
  );
  if (problems.length) fail(problems.join("; "));
  console.log("[restore-drill] PASSED: every table and row count matches the backup.");
}

main().catch((e) => fail(e.message));
