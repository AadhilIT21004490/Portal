# Operations: security, data protection, backups and checks

What has to be set up and repeated after launch, for Phase 9 (NFR-1.x, NFR-2.x, NFR-3.x, NFR-4.3).
Deployment basics are in `DEPLOYMENT.md`.

## 1. Security settings on the server (NFR-1.1, NFR-1.6)

The app sends these headers on every response (`next.config.ts`): HSTS (2 years, preload),
`Content-Security-Policy` (scripts, frames and uploads only from the site, the storage bucket,
Cloudflare Turnstile and Sentry), `X-Frame-Options: DENY`, `nosniff`, `Referrer-Policy`,
`Permissions-Policy`. The CSP's storage origin is read from `S3_ENDPOINT` and `S3_BUCKET`
**at build time**, so build with the production environment loaded.

nginx in front of the app on the VPS must:

- serve HTTPS only (TLS 1.2+; certbot) and redirect port 80 to 443;
- pass the real host and client address, which the CSRF and rate-limit checks rely on:

  ```nginx
  proxy_set_header Host              $host;
  proxy_set_header X-Forwarded-Host  $host;
  proxy_set_header X-Forwarded-Proto $scheme;
  proxy_set_header X-Forwarded-For   $proxy_add_x_forwarded_for;
  client_max_body_size 1m;   # uploads go straight to storage, not through nginx
  ```

- set `TRUSTED_PROXY_HOPS` to the number of proxies that append to `X-Forwarded-For`
  (1 for nginx alone; 2 if Cloudflare is in front of nginx). The app takes the client IP
  that many entries from the right, so a forged header cannot dodge the rate limits.

Checks that run in CI: `tests/unit/guard-coverage.test.ts` fails if any Server Action or
Route Handler does not start with a guard (NFR-1.3); `npm audit` findings are reviewed
each release (see section 6).

## 2. Personal data requests (NFR-1.7, PDPA No. 9 of 2022)

- **ID numbers** are shown only on admin pages. The portal builds its data from a fixed list
  of fields, and `tests/e2e/phase9-privacy.spec.ts` checks no portal page carries the number.
- **A copy of their data:** students use _Profile → Your data → Download my data_ (JSON).
  ACL can download the same from the student's page (_Personal data → Download data_).
  Both are recorded in the audit log.
- **Deletion:** a student asks from _Profile → Your data_; admins get a "Data deletion request"
  notification. Confirm the request with the student, then on their page choose
  _Erase personal data_ and type `ERASE`. This:
  - replaces name, email, WhatsApp, ID number, location, registration answers, mock notes,
    score comments, submission notes and feedback, and notifications;
  - deletes their documents and submitted work from storage (registration files, CV and case
    studies, mock reports, candidate materials, submissions, marked scripts, drafts);
  - clears their details from audit-log snapshots (the only change the audit log allows, and
    only inside the erasure; rows are never removed);
  - closes their sign-in and withdraws active enrolments.

  Fees, balances due, payments, refunds and **payment receipts are kept** for tax records,
  without the name, so Finance totals do not change. Emails already sent (Resend logs) and
  backups age out on their own schedule (backups after 30 days).

## 3. Backups and restore (NFR-3.2, NFR-3.3)

Three layers:

1. **Supabase's own backups.** On the Pro plan Supabase takes daily backups (kept 7 days).
   Point-in-time recovery is a paid add-on (Project settings → Add-ons → PITR); turn it on for
   production to meet "point-in-time recovery". Restore from the Supabase dashboard.
2. **Nightly dump kept 30 days**, taken by `scripts/backup-db.mjs` from the VPS:

   ```cron
   15 2 * * *  cd /srv/acl-portal && node --env-file=.env.production scripts/backup-db.mjs >> /var/log/acl-backup.log 2>&1
   ```

   It needs `pg_dump` 17 (`apt install postgresql-client-17` from the PostgreSQL apt
   repository) and a **session-mode** connection string (`BACKUP_DATABASE_URL`, port 5432).
   Each dump has a `.json` manifest with every table's row count. Set `BACKUP_S3_BUCKET` to
   copy dumps off the server (a private bucket of their own, e.g. an R2 bucket with a
   30-day lifecycle rule).

3. **Uploaded files** live in the storage bucket. Turn on object versioning or a 30-day
   lifecycle for deleted versions where the provider supports it (NFR-3.4).

**RPO** (data you can lose): 24 hours with the nightly dump; minutes with PITR.
**RTO** (time to recover): a 15 MB dump restores in under a minute; with redeploy and DNS,
well inside 4 hours.

### Restore drill (every 3 months)

1. Create an empty scratch database (a throwaway Supabase project, or a local Postgres 17).
2. Run, with the dump to test:

   ```sh
   RESTORE_DATABASE_URL=postgresql://...scratch... npm run db:restore-drill -- backups/acl-YYYY-MM-DDTHH-MM-SS.dump
   ```

   The drill refuses a database that already has tables, restores the dump and compares every
   table's row count and the migration history with the manifest. It exits non-zero on any
   difference.

3. Point a local copy of the app at the scratch database and sign in, to check by eye.
4. Note the date, dump and result in the table below, then delete the scratch database.

| Date | Dump | Result | By  |
| ---- | ---- | ------ | --- |
|      |      |        |     |

## 4. Performance checks (NFR-2.1, NFR-2.2, NFR-2.4)

- **Page speed:** `E2E_BASE_URL=https://staging... npm run test:perf` measures Largest
  Contentful Paint for login, registration, portal home, portal payments and the admin
  dashboard on Lighthouse's slow-4G phone profile, and fails above 2.5 s.
- **Load:** `E2E_BASE_URL=https://staging... LOAD_ASSERT=1 npm run test:load` runs 100
  concurrent users for 30 s (`LOAD_USERS`, `LOAD_SECONDS`) over public and signed-in pages
  and fails if p95 is over 500 ms. Run it against staging or the VPS: from a laptop the
  distance to the database dominates (see the Phase 9 notes in CLAUDE.md).
- Long lists page at 50 rows; dashboard and finance totals are summed in SQL.
- Keep the app and the database in the same region (Supabase `ap-southeast-1`, Singapore):
  each page makes a handful of sequential queries, so round-trip time is the main cost.

## 5. Accessibility (NFR-4.3)

`tests/e2e/phase9-a11y.spec.ts` runs axe-core (WCAG 2.1 A and AA rules) on the public,
student and admin pages, including a 360 px phone. Automated rules catch most but not all
issues: before launch, also tab through registration, sign-in, Pay & upload and an admin
payment confirmation with the keyboard only, and read one page with a screen reader
(NVDA on Windows or VoiceOver on a phone).

## 6. Dependency warnings

`package.json` `overrides` pin patched versions of `effect` (Prisma CLI), `postcss` (Next's
build), `unzipper` and `uuid` (ExcelJS). `npm audit` still lists `glob` 7 inside ExcelJS's zip
library (moderate): it only matters for folder walks with ignore patterns, which exports never
do, and newer `glob` breaks that library. Re-check on each release; drop the overrides when
Next, Prisma and ExcelJS ship the fixes themselves.
