# ACL Academy Portal

Read `docs/SPEC.md` before any task. Build phase by phase (Part B, section B6). Cite requirement IDs (FR-x.y, NFR-x.y) in commit messages and PR titles. Use the prototype (`docs/prototype/ACL_Academy_Portal.html`) only for layout and workflow; follow Part A of the spec when they disagree.

## Status

- Phase 0 (Foundation): done, except deploying staging, which needs ACL's GitHub, Vercel and Sentry accounts.
- Next: Phase 1 (Auth, roles, schema core).

## Rules for every task

- Every Server Action and Route Handler calls `requireAdmin()` or `requireOwnStudent()` first. UI-only or middleware-only checks are not enough (NFR-1.3).
- Money is `NUMERIC(14,2)`, rates `NUMERIC(14,6)`. Never a JS number for money: use strings or `Prisma.Decimal`, sum in SQL, format with `src/lib/money.ts` (NFR-5.1).
- Archive (soft delete), never remove (NFR-5.3).
- Store UTC; show Asia/Colombo with `src/lib/dates.ts`; mocks also show the candidate's zone (NFR-5.4).
- Dates DD MMM YYYY; money with currency code and thousands separators (NFR-4.4).
- Date-based statuses live in `src/server/status.ts` only. Components draw them; they never compute them.
- Payment maths, status rules and access control need unit tests (NFR-6.3).
- Do not build attendance or lifetime-access requests (D-1, D-2).

## Conventions

- Theme tokens are in `src/app/globals.css`: `primary-*` (#0F3590), `accent-*` (#F5925A), `bg-page` (#F4F1EA). Poppins only. Course colours come from `COURSE_TONES` in `src/components/kit/tones.ts`.
- Custom breakpoints: `tab:` = 600 px (tables become cards below it), `nav:` = 900 px (admin sidebar becomes chips below it).
- Shared components live in `src/components/kit` (spec B6 Phase 0 list) and `src/components/ui` (shadcn-style primitives). See them all at `/admin/ui-kit`.
- File type and size rules are in `src/lib/files.ts`; the server must repeat them.

## Commands

- `npm run dev`, `npm run build`
- `npm run lint`, `npm run typecheck`, `npm test`, `npm run format`
- `docker compose up -d` starts local Postgres (used from Phase 1)
