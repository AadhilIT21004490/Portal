# ACL Academy Portal

Read `docs/SPEC.md` before any task. Build phase by phase (Part B, section B6). Cite requirement IDs (FR-x.y, NFR-x.y) in commit messages and PR titles. Use the prototype (`docs/prototype/ACL_Academy_Portal.html`) only for layout and workflow; follow Part A of the spec when they disagree.

## Status

- Phase 0 (Foundation): done, except staging deploy (needs ACL's GitHub, Vercel, Sentry accounts).
- Phase 1 (Auth, roles, schema core): done. Migrated on the dev Supabase project; e2e exit check passes.
- Phase 2 (Courses, batches, dashboard tiles): done; e2e exit check passes. Launch-course details to confirm are listed in `prisma/seed-data/launch-courses.ts`.
- Phase 3 (Registrations and students): done; e2e exit check passes on a phone viewport.
- Phase 4 (Payments): done; e2e exit check passes. Set `CRON_SECRET` on Vercel for the nightly reminders.
- Phase 5 (Classes, materials, notices): done; e2e exit check passes.
- Phase 6 (Student portal): done; e2e exit check passes on a 360 px phone, plus student-isolation tests.
- Phase 7 (Mock Interview Program and assessments): done; e2e exit check passes, plus an assessments test on a 360 px phone.
- Phase 8 (Finance): done; e2e exit check matches hand-worked figures for a test month, including the Excel and PDF exports.
- Phase 9 (Hardening and data protection): done; security, privacy, LCP and accessibility checks pass. Still to do on the server: the 100-user load test and the first restore drill (docs/OPERATIONS.md).
- Next: Phase 10 (UAT, data migration, launch).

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
- "Forgot password" (`requestPasswordReset()`) is for students only (D-9); the reply is the same for every email. `peekAuthToken()` also refuses a `password_reset` token for an admin. Admins recover with the `link` command above.
- File uploads: add the owner type to `FILE_OWNER_RULES` in `src/server/files-policy.ts`, then use `<FileUploader ownerType=...>`.
- The header bell (`src/components/layout/notification-bell.tsx`) opens a Radix popover with the latest 6 notifications, loaded on open through `src/app/actions/notifications.ts`. Opening one marks it read and follows its link; × archives it. Give each new notification type an icon and colour in `KINDS` there.
- Email wording lives in `src/server/email/templates.ts` and is editable in Settings; send with `sendTemplate()`.
- Prisma 7: generated client in `src/generated/prisma` (git-ignored, built on install). Migrations need `DIRECT_URL`. Constraints Prisma cannot express go at the end of the migration SQL by hand.
- Supabase exposes `public` tables through its Data API. Every migration that creates a table ends with `ALTER TABLE "<name>" ENABLE ROW LEVEL SECURITY;` (no policies; the app connects as owner and bypasses RLS). `npm run db:check-rls` fails if any table was missed.
- E2E helpers (`tests/e2e/helpers.ts`) use plain `pg`, not Prisma: Playwright loads tests as CommonJS and the Prisma 7 client is ES-module only.

## Courses and batches (Phase 2)

- Batches and Mock Interview sessions share the `batches` table; `course.grouping` says which. Use `groupWord()` from `src/lib/courses.ts` for labels.
- Workspace sections are listed once in `workspaceSections()` (`src/lib/courses.ts`). Unbuilt sections render through `[batchId]/[section]/page.tsx` as placeholders; a phase that builds one adds a static folder (e.g. `[batchId]/students/`), which wins over `[section]`.
- Route params load through `loadCourse()` / `loadBatch()` in `src/app/(admin)/admin/courses/load.ts` (UUID check, archived = 404).
- Form validation lives in `src/server/validation/` (pure, unit tested); constants the browser needs live in `src/lib/` so Zod stays out of client bundles.
- Never export a function or constant from a `"use client"` file for a server component to call: it becomes a client reference and throws at render. Shared values go in a plain module (see `courses/form-values.ts`).
- Long forms submit through `onSubmit` (as `FormDialog` and `CourseForm` do), not `<form action>`: React 19 resets the form after an action, losing input on a validation error.
- DATE columns (batch dates, later due dates) arrive as UTC midnight: show them with `formatDay()`, read inputs with `parseDateInput()`. Class times are "HH:MM" Sri Lanka wall-clock strings.
- "Delete course" (course page and Course settings) is `deleteCourse()` in `src/server/services/courses.ts`: the admin types the course code, then the course, its batches, their enrolments and pending applications are archived in one transaction, with a `course_delete` audit entry. Readers already skip archived courses, batches and enrolments, so its payments leave Finance and its students lose it in the portal.
- Upload owners that belong to a record use `owner: "required"` in `FILE_OWNER_RULES` plus an `OWNER_EXISTS` check in `src/server/services/files.ts`.

## Registrations and students (Phase 3)

- Public registration lives under `/register` (`slugify(course.code)/slugify(batch.code)`; sessions at `/register/mock-interview/[session]`). `submitRegistrationAction` is the one public Server Action: Turnstile, rate limit and the open-batch check stand in for `requireAdmin()`.
- Applicant uploads use a browser-made `draftKey` as `files.owner_id` (`owner: "draft"` rules, `/api/register/uploads/*`); submit moves them to the registration id.
- `enrolStudent()` (`src/server/services/enrolments.ts`) is the only way to create an enrolment: it finds or creates the student, creates the one "Course fee" instalment row, records an optional confirmed first payment and emails access. Approve and "Add student" both use it.
- Payment maths is in `src/server/payments-math.ts` (cents as bigint); instalment status in `src/server/status.ts`. `payments.applied_amount` is the amount in the enrolment currency; a trigger locks the rate and amounts of confirmed payments.
- Interactive transactions pass `TX_OPTIONS` (`src/server/db.ts`): audited writes plus a remote pooler outrun Prisma's 5 s default.
- Exports go through `src/server/exports.ts` (formula-injection guard) and are audited.
- Every admin table has an "Excel" button: `<ExportButton table="..." query={filters}>` (kit) links to `/api/exports/table/[table]`, which runs the builder in `TABLE_EXPORTS` (`src/server/table-exports.ts`) with the page's filters across all pages, writes the workbook with `toXlsx()` (`src/server/xlsx.ts`) and audits it. A new table adds a builder that reads the same service as its page. The roster (`/api/exports/batch/[id]`, also CSV) and Finance (`/api/exports/finance`, also PDF) keep their own routes.
- Without `RESEND_API_KEY`, setting `EMAIL_OUTBOX_DIR` makes emails append to `outbox.jsonl`; e2e reads sign-in links from it.
- E2E runs on one worker (shared database and rate limits). Dev-server first-compile reloads can make runs flaky; for a reliable run use a production build: `NEXT_DIST_DIR=.next-build npm run build`, then `RESEND_API_KEY= NEXT_DIST_DIR=.next-build EMAIL_OUTBOX_DIR=test-results/outbox npx next start -p 3100` (blank the key so emails go to the outbox even when `.env.local` has a real one), then `E2E_BASE_URL=http://localhost:3100 npm run test:e2e`. `.next-build` leaves `npm run dev`'s `.next` alone.

## Payments (Phase 4)

- `src/server/services/payments.ts` is the one source of money figures: `paidByEnrolment()` (confirmed minus refunds, enrolment currency), `batchMoney()`, `paymentsOverviewLkr()`. Every view (profile, roster, batch, course, dashboard, All payments) reads from it, so totals agree.
- Pending payments never count as paid. Confirm/reject go through `confirmPayment`/`rejectPayment`, which update only from `pending`.
- Rates lock on confirm: triggers `payments_lock_rate` and `refunds_lock_rate` refuse changes. The only way round is `overridePaymentRate()`, which sets `acl.rate_override` inside its transaction and writes a "rate_override" audit entry with the reason (FR-7.8, NFR-5.2).
- No payment plans (D-7): students pay any amount; the balance due is net fee minus paid. Each enrolment has one live `instalments` row ("Course fee", the net fee) that carries the due date and reminder stamps; `updateFee()` keeps its amount in step. Show it with `<DuePayment>` (`src/components/kit/due-payment.tsx`); `enrolmentMoney()` returns `balance`, `dueDate` and `status` (`feeStatus()` in `status.ts`).
- Batches carry a default `feeDueDate`; enrolments follow it until edited per student (`updateDueDate`).
- Nightly reminders: `/api/cron/reminders` (Vercel cron, Bearer `CRON_SECRET`) runs `runPaymentReminders()`; each instalment is stamped before its email so it is never sent twice.
- Default exchange rates (FR-14.3): `/api/cron/exchange-rates` (daily, Bearer `CRON_SECRET`) and "Update now" run `updateRatesFromFeed()` in `src/server/services/exchange-rates.ts`; the feed maths and the 5% rule are in `src/server/exchange-rate-feed.ts`. `held` rates are never used until accepted, so read rates through `currentRates()`. Typing in a rate switches that currency to Manual. The ExchangeRate-API credit link on the Exchange rates page is required by its terms.
- Due-soon/overdue rules are `reminderFor()` and `feeStatus()` in `src/server/status.ts`.

## Classes and notices (Phase 5)

- Classes are `ClassSession` rows (table `classes`), one per number per batch. New batches are filled from the syllabus and dated from the batch start date, class days and times (`scheduleDates()` in `src/server/class-schedule.ts`). Upcoming/today/completed is `classStatus()` in `src/server/status.ts`.
- Empty calendar slots upload through `<FileUploader resolveOwnerId>`, which creates the class on the first file (FR-5.3).
- A class shows its own `class_material` files plus the `syllabus_material` files of its syllabus item.
- "All batches" on class details copies the details to that class number in the other batches of the course; dates stay per batch.
- Notices: audience `all` / `course` / `batch` (a CHECK keeps the ids consistent). Recipients are users with an active enrolment in a live batch (`noticeRecipients()`).
- Bulk emails (reschedules, notices) go out after the response through `later()` (`src/server/background.ts`); portal notifications are written first.
- Student links point at `/portal/classes` and `/portal/notices`. Phase 6 builds those pages and widens read access to `class_material` and `notice_attachment`.

## Student portal (Phase 6)

- Portal pages load through `loadMyPortal()` (`src/app/(student)/portal/load.ts`): the signed-in student's own `portalData()` (`src/server/services/portal.ts`), which reuses `studentProfile()` and `listClasses()`, so money and classes match the admin views.
- Views live in `src/components/portal/` and take `PortalLinks`. Admin "View as student" (`/admin/students/[id]/portal?tab=`) renders the same views read-only with `previewLinks()` (no upload, no edit forms).
- File read rule "related" (`src/server/files-policy.ts`): admins always; students only after `STUDENT_CAN_READ` in `src/server/services/files.ts` confirms the record is theirs (own payment, a class of their active batch, their course syllabus, a notice that reaches them). New student-visible owner types need a rule there.
- Pay & upload: receipts upload as `student_receipt_draft` under a browser draft key (rate-limited per student); `submitStudentPayment()` checks ownership, creates a pending payment, moves the receipts to `payment_receipt` and notifies admins.
- Another student's ids behave like missing ones (404 or "not found"), never "forbidden".

## Mock interviews and assessments (Phase 7)

- Mocks (`mocks`, `mock_scores`) belong to an enrolment; number 1 to 3 and at most `enrolments.mock_package`. Book and edit through `saveMock()` in `src/server/services/mocks.ts`. Report Sent/Pending/Overdue is `mockReportStatus()` in `src/server/status.ts` (Overdue after 3 Sri Lanka days).
- Uploading a `mock_report` file marks the report Sent: `AFTER_READY` in `src/server/services/files.ts` calls `reportUploaded()`, which replaces any earlier report and notifies and emails the candidate. Removing the report clears `report_sent_at`.
- Candidates see the report, and the score sheet only when it is shared (`published`) and the report is sent. `mock_file` (brief, questions) and mock notes are for ACL only.
- Assessments: six per batch of a course with `has_assessments`. They are created with the batch, lazily on the Assessments page (`ensureAssessments()`), and by a backfill migration for older batches. Status and late flag are `assessmentStatus()` and `isLateSubmission()` in `status.ts`.
- Submissions keep every version. Students submit `submission_draft` files under a draft key (as with receipts), which then move to `submission_file`. ACL adds work received by email or WhatsApp as a new version (`addReceivedWork()` through `<FileUploader resolveOwnerId>`). Once a version is marked, no new version is accepted, and only the newest version can be marked.
- Plain data for the client components is built in `courses/mock-views.ts` and `courses/assessment-views.ts`. `StackTable` renders both the table and the phone cards, so e2e tests pick `.first()` for file inputs inside it.
- The dashboard's "Coming up" list is built by `comingUp()` in `src/server/services/dashboard.ts`. The alerts come from `mockReportAlerts()` and `submissionsToMark()`.

## Finance (Phase 8)

- `src/server/services/finance.ts` is the one source of finance figures. `financeReport(year, month?)` sums LKR in SQL by month, course, kind and category: confirmed payments (by paid_on) minus refunds (by refunded_on), with live enrolment and batch as on All payments, plus live expenses. The dashboard's `financeSummary()` and the exports use the same report.
- Tax and totals use the bigint maths in `src/server/finance-math.ts`. `taxOn()` taxes positive profit only, rounded half up; it returns null while Settings has no tax rate (O-1). Monthly tax is on each month's own profit. Years are calendar years.
- Expenses: the 12 categories are in `src/lib/finance.ts`. Amount, currency, rate and LKR value are locked by the `expenses_lock_rate` trigger, so edits change details only; to fix the money, archive the expense and add it again. Receipts use `expense_receipt` (admin only).
- Exports: `/api/exports/finance?year=&month=&format=xlsx|pdf` (audited). The PDF uses `@react-pdf/renderer` (`src/server/finance-pdf.tsx`, listed in `serverExternalPackages`).

## Insights

- `/admin/insights` (FR-2.7) draws `insightsReport(year, courseId?)` (`src/server/services/insights.ts`), which reuses `batchMoney()`, `overdueBalances()` and `financeReport()` so it agrees with the dashboard, All payments and Finance. Collection and overdue are as of today; the rest belongs to the chosen year. Ratios are in `src/server/insights-math.ts`; the overdue age rule is `overdueAge()` in `status.ts`.
- Charts use the shadcn/ui component in `src/components/ui/chart.tsx` (Recharts). Colours are in `src/lib/insights.ts`, in an order checked for colour blindness: keep it. Money is turned into a number only to place a mark; tooltips print the original text. Each chart needs its figures as a table too ("Show the numbers").

## Hardening and data protection (Phase 9)

- `tests/unit/guard-coverage.test.ts` parses every Server Action and Route Handler and fails if one does not start with a guard. Public entry points must be added to its allow-lists with the reason.
- Route Handlers refuse cross-site `Origin` headers (`crossSiteOrigin()` in `src/server/http/origin.ts`, called by `apiGuard()` and the public upload routes). Server Actions get the same check from Next.js.
- The CSP is built in `src/config/csp.ts` from `S3_ENDPOINT`/`S3_BUCKET` at build time. A new third-party script, frame or upload host must be added there.
- Client IPs come from `ipFromHeaders()`: the `TRUSTED_PROXY_HOPS`-th `X-Forwarded-For` entry from the right, never the left-most.
- PDPA: `src/server/services/privacy.ts` has `personalDataExport()`, `requestErasure()` and `eraseStudentData()`. Erasure anonymises in place with the base client (the audited client would copy old values into the audit log) and may rewrite audit snapshots only inside its transaction (`acl.pdpa_erasure`). Money records and payment receipts stay. New tables holding student personal data must be added to the erasure and the export.
- Prisma `relationJoins` is on: nested `include`s run as one query. The pg pool size is `DATABASE_POOL_MAX` (default 20). Contact and policy settings are cached for 60 s per process; `writeSetting()` clears them.
- Checks: `npm run test:perf` (LCP on slow 4G), `npm run test:load` (100 users; assert with `LOAD_ASSERT=1` on staging), `tests/e2e/phase9-a11y.spec.ts` (axe, WCAG 2.1 AA). Backups: `npm run db:backup` and `npm run db:restore-drill`; see `docs/OPERATIONS.md`.
- A Playwright global teardown archives leftover "E2E ..." courses after every run.

## Conventions

- Theme tokens are in `src/app/globals.css`: `primary-*` (#0F3590), `accent-*` (#F5925A), `bg-page` (#F4F1EA). Fonts (from `next/font` in `src/app/layout.tsx`): Inter for text (`font-sans`), Plus Jakarta Sans for h1–h4 and key figures (`font-display`), JetBrains Mono for codes (`font-mono`). Course colours come from `COURSE_TONES` in `src/components/kit/tones.ts`.
- Custom breakpoints: `tab:` = 600 px (tables become cards below it), `nav:` = 900 px (the sidebar becomes a slide-in drawer below it).
- Signed-in pages (admin, portal, account) render inside `AppShell` (`src/components/layout/app-shell.tsx`): full-height left sidebar, slim header with the bell and account menu, content up to 100rem wide. Menu entries live in `nav-config.ts` (icons by key, so server layouts can pass them). The batch workspace sections are a tab bar under the batch header.
- Every table is a `StackTable` (`src/components/kit/stack-table.tsx`), a card with a title, search, "Sort by", S.No, "Showing … entries" and page numbers, 20 rows a page (`TABLE_PAGE_SIZE` in `src/lib/table.ts`). By default it searches, sorts (columns with `sort`) and pages the rows it was given in the browser. A list that can grow passes `paging` instead: search, sort and page live in the URL (`readQuery()`, `readSort()`, `SORTS`), the service does the work, and the page passes `q` and `sort` to its `ExportButton` too. `kind="summary"` is for totals in a fixed order, `kind="embedded"` for inside another card. `avatar` adds a person's initials.
- `StackTable` cells wrap at word breaks; right-aligned (money) cells stay on one line, and `wrap: true` gives long-text columns a 12rem minimum. Truncate emails in tables (`max-w-[14rem] truncate` with a `title`).
- Shared components live in `src/components/kit` (spec B6 Phase 0 list) and `src/components/ui` (shadcn-style primitives). See them all at `/admin/ui-kit`.
- File type and size rules are in `src/lib/files.ts`; the server must repeat them.

## Commands

- `npm run dev`, `npm run build`
- `npm run lint`, `npm run typecheck`, `npm test`, `npm run format`
- `npm run db:migrate` (dev), `npm run db:deploy` (staging/prod), `npm run db:seed`
- `npm run test:e2e` (Playwright; needs database and storage in .env.local)
