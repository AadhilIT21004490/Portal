# ACL Academy Portal

Read `docs/SPEC.md` before any task. Build phase by phase (Part B, section B6). Cite requirement IDs (FR-x.y, NFR-x.y) in commit messages and PR titles. Use the prototype (`docs/prototype/ACL_Academy_Portal.html`) only for layout and workflow; follow Part A of the spec when they disagree.

## Status

- Phase 0 (Foundation): done, except staging deploy (needs ACL's GitHub, Vercel, Sentry accounts).
- Phase 1 (Auth, roles, schema core): done. Migrated on the dev Supabase project; e2e exit check passes.
- Next: Phase 2 (Courses, batches, dashboard tiles).

## Rules for every task

- Every Server Action and Route Handler calls `requireAdmin()` or `requireOwnStudent()` first. UI-only or middleware-only checks are not enough (NFR-1.3).
- Money is `NUMERIC(14,2)`, rates `NUMERIC(14,6)`. Never a JS number for money: use strings or `Prisma.Decimal`, sum in SQL, format with `src/lib/money.ts` (NFR-5.1).
- Archive (soft delete), never remove (NFR-5.3).
- Store UTC; show Asia/Colombo with `src/lib/dates.ts`; mocks also show the candidate's zone (NFR-5.4).
- Dates DD MMM YYYY; money with currency code and thousands separators (NFR-4.4).
- Date-based statuses live in `src/server/status.ts` only. Components draw them; they never compute them.
- Payment maths, status rules and access control need unit tests (NFR-6.3).
- Do not build attendance or lifetime-access requests (D-1, D-2).

## Auth and data access (Phase 1)

- Guards live in `src/server/auth/guards.ts`: `requireAdmin()`, `requireStudent()`, `requireOwnStudent(ownerUserId)`, `requireUser()`, and `apiGuard()` for Route Handlers. Each returns `ctx = { user, ip, db }`.
- Write through `ctx.db`: it records audit_log rows as that user. The base `prisma` client (src/server/db.ts) is for reads and for system writes that log their own audit entry. Add new business models to `AUDITED_MODELS`.
- Hard deletes throw (except RateLimit). Archive with `archivedAt`.
- Sessions are Auth.js JWT cookies; `users.session_version` is checked on every request, so bump it to sign a user out everywhere.
- Admins must have TOTP 2FA (NFR-1.4). Rescue commands: `npm run admin -- link|reset-2fa|unlock <email>`.
- File uploads: add the owner type to `FILE_OWNER_RULES` in `src/server/files-policy.ts`, then use `<FileUploader ownerType=...>`.
- Email wording lives in `src/server/email/templates.ts` and is editable in Settings; send with `sendTemplate()`.
- Prisma 7: generated client in `src/generated/prisma` (git-ignored, built on install). Migrations need `DIRECT_URL`. Constraints Prisma cannot express go at the end of the migration SQL by hand.
- Supabase exposes `public` tables through its Data API. Every migration that creates a table ends with `ALTER TABLE "<name>" ENABLE ROW LEVEL SECURITY;` (no policies; the app connects as owner and bypasses RLS). `npm run db:check-rls` fails if any table was missed.
- E2E helpers (`tests/e2e/helpers.ts`) use plain `pg`, not Prisma: Playwright loads tests as CommonJS and the Prisma 7 client is ES-module only.

## Conventions

- Theme tokens are in `src/app/globals.css`: `primary-*` (#0F3590), `accent-*` (#F5925A), `bg-page` (#F4F1EA). Poppins only. Course colours come from `COURSE_TONES` in `src/components/kit/tones.ts`.
- Custom breakpoints: `tab:` = 600 px (tables become cards below it), `nav:` = 900 px (admin sidebar becomes chips below it).
- Shared components live in `src/components/kit` (spec B6 Phase 0 list) and `src/components/ui` (shadcn-style primitives). See them all at `/admin/ui-kit`.
- File type and size rules are in `src/lib/files.ts`; the server must repeat them.

## Commands

- `npm run dev`, `npm run build`
- `npm run lint`, `npm run typecheck`, `npm test`, `npm run format`
- `npm run db:migrate` (dev), `npm run db:deploy` (staging/prod), `npm run db:seed`
- `npm run test:e2e` (Playwright; needs database and storage in .env.local)
