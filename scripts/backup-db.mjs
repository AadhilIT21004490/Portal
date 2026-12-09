#!/usr/bin/env node
/**
 * Nightly database backup (NFR-3.2, NFR-3.3). Run from cron on the server:
 *
 *   15 2 * * *  cd /srv/acl-portal && node --env-file=.env.production scripts/backup-db.mjs >> /var/log/acl-backup.log 2>&1
 *
 * 1. Counts the rows of every table in the public schema (the manifest).
 * 2. Dumps the public schema with pg_dump (custom format, compressed).
 * 3. Keeps BACKUP_RETENTION_DAYS (30) of dumps in BACKUP_DIR (./backups).
 * 4. If BACKUP_S3_BUCKET is set, also uploads the dump and manifest there and
 *    removes copies older than the retention period. Use a bucket of its own,
 *    not the files bucket.
 *
 * Environment:
 *   BACKUP_DATABASE_URL  session-mode connection (port 5432); falls back to DIRECT_URL.
 *                        pg_dump does not work through the transaction pooler (6543).
 *   PG_BIN               folder holding pg_dump, if it is not on PATH.
 *   BACKUP_DIR, BACKUP_RETENTION_DAYS, BACKUP_S3_BUCKET, BACKUP_S3_PREFIX (default "db/").
 *   S3_ENDPOINT, S3_REGION, S3_ACCESS_KEY_ID, S3_SECRET_ACCESS_KEY, S3_FORCE_PATH_STYLE
 *                        as for the app; BACKUP_S3_* versions override them.
 */
import { spawn } from "node:child_process";
import { mkdir, readdir, readFile, rm, stat, writeFile } from "node:fs/promises";
import { join } from "node:path";
import { tableCounts } from "./backup-db-counts.mjs";

const env = process.env;
const url = env.BACKUP_DATABASE_URL || env.DIRECT_URL;
if (!url) fail("Set BACKUP_DATABASE_URL (or DIRECT_URL).");
const dir = env.BACKUP_DIR || "backups";
const keepDays = Number(env.BACKUP_RETENTION_DAYS || 30);
const bin = (name) => (env.PG_BIN ? join(env.PG_BIN, name) : name);

function fail(msg) {
  console.error(`[backup] ${msg}`);
  process.exit(1);
}

function run(cmd, args) {
  return new Promise((resolve, reject) => {
    const p = spawn(cmd, args, { stdio: ["ignore", "inherit", "inherit"] });
    p.on("error", reject);
    p.on("exit", (code) => (code === 0 ? resolve() : reject(new Error(`${cmd} exited ${code}`))));
  });
}

async function s3() {
  const bucket = env.BACKUP_S3_BUCKET;
  if (!bucket) return null;
  const { S3Client } = await import("@aws-sdk/client-s3");
  return {
    bucket,
    prefix: env.BACKUP_S3_PREFIX ?? "db/",
    client: new S3Client({
      endpoint: env.BACKUP_S3_ENDPOINT || env.S3_ENDPOINT,
      region: env.BACKUP_S3_REGION || env.S3_REGION || "auto",
      forcePathStyle: (env.BACKUP_S3_FORCE_PATH_STYLE || env.S3_FORCE_PATH_STYLE) === "true",
      credentials: {
        accessKeyId: env.BACKUP_S3_ACCESS_KEY_ID || env.S3_ACCESS_KEY_ID,
        secretAccessKey: env.BACKUP_S3_SECRET_ACCESS_KEY || env.S3_SECRET_ACCESS_KEY,
      },
    }),
  };
}

async function main() {
  const started = new Date();
  const stamp = started.toISOString().replace(/[:.]/g, "-").slice(0, 19);
  const base = `acl-${stamp}`;
  await mkdir(dir, { recursive: true });
  const dumpPath = join(dir, `${base}.dump`);
  const manifestPath = join(dir, `${base}.json`);

  const before = await tableCounts(url);
  await run(bin("pg_dump"), [
    "--format=custom",
    "--compress=9",
    "--schema=public",
    "--no-owner",
    "--no-privileges",
    `--file=${dumpPath}`,
    `--dbname=${url}`,
  ]);
  const size = (await stat(dumpPath)).size;
  const manifest = {
    createdAt: started.toISOString(),
    file: `${base}.dump`,
    bytes: size,
    ...before,
  };
  await writeFile(manifestPath, JSON.stringify(manifest, null, 2));
  console.log(
    `[backup] ${dumpPath}: ${(size / 1024).toFixed(0)} KiB, ${Object.keys(before.counts).length} tables, last migration ${before.migrations.last}`,
  );

  // Local retention.
  const cutoff = Date.now() - keepDays * 24 * 3600_000;
  for (const name of await readdir(dir)) {
    if (!/^acl-.*\.(dump|json)$/.test(name)) continue;
    const p = join(dir, name);
    if ((await stat(p)).mtimeMs < cutoff) await rm(p);
  }

  const remote = await s3();
  if (remote) {
    const { PutObjectCommand, ListObjectsV2Command, DeleteObjectCommand } =
      await import("@aws-sdk/client-s3");
    for (const p of [dumpPath, manifestPath])
      await remote.client.send(
        new PutObjectCommand({
          Bucket: remote.bucket,
          Key: `${remote.prefix}${p.split(/[\\/]/).pop()}`,
          Body: await readFile(p),
        }),
      );
    let token;
    do {
      const page = await remote.client.send(
        new ListObjectsV2Command({
          Bucket: remote.bucket,
          Prefix: remote.prefix,
          ContinuationToken: token,
        }),
      );
      for (const o of page.Contents ?? [])
        if (o.LastModified && o.LastModified.getTime() < cutoff)
          await remote.client.send(new DeleteObjectCommand({ Bucket: remote.bucket, Key: o.Key }));
      token = page.IsTruncated ? page.NextContinuationToken : undefined;
    } while (token);
    console.log(`[backup] uploaded to s3://${remote.bucket}/${remote.prefix}${base}.dump`);
  }
}

main().catch((e) => fail(e.message));
