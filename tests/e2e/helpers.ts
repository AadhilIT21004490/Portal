import { randomUUID } from "node:crypto";
import { hash } from "@node-rs/argon2";
import { config } from "dotenv";
import { Pool } from "pg";
import type { Page } from "@playwright/test";
import { encryptSecret, hashToken, randomToken } from "../../src/server/auth/crypto";
import { generateTotpSecret, totpAt } from "../../src/server/auth/totp";

// Plain pg, not the generated Prisma client: Playwright loads tests as CommonJS,
// and the Prisma 7 client is ES-module only.
config({ path: [".env.local", ".env"], quiet: true });
const pool = new Pool({
  connectionString: process.env.DIRECT_URL ?? process.env.DATABASE_URL,
  max: 2,
});

/** A fresh admin with a password and no two-factor yet. E2E users use the .test domain. */
export async function createTestAdmin() {
  const stamp = `${Date.now()}-${Math.random().toString(36).slice(2, 7)}`;
  const id = randomUUID();
  const email = `e2e-admin-${stamp}@example.test`;
  const password = `E2e-pass-${stamp}`;
  const name = `E2E Admin ${stamp.slice(-5)}`;
  await pool.query(
    `INSERT INTO users (id, email, name, role, password_hash, updated_at)
     VALUES ($1, $2, $3, 'admin', $4, now())`,
    [id, email, name, await hash(password)],
  );
  return { id, email, password, name };
}

export async function countAudit(entityId: string, action: string) {
  const { rows } = await pool.query<{ n: number }>(
    `SELECT count(*)::int AS n FROM audit_log WHERE entity_id = $1 AND action = $2`,
    [entityId, action],
  );
  return rows[0]?.n ?? 0;
}

/** Code for the next 30-second step, so it is never a replay of the code just used. */
export function nextCode(secret: string, offsetSteps = 0) {
  return totpAt(secret, Date.now() + offsetSteps * 30_000);
}

/** Archive (never delete) test users afterwards. */
export async function archiveUser(id: string) {
  await pool.query(
    `UPDATE users SET archived_at = now(), active = false, updated_at = now() WHERE id = $1`,
    [id],
  );
}

/** Repeated local runs share one IP; clear sign-in counters so earlier runs do not throttle this one. */
export async function resetSignInRateLimits() {
  await pool.query(`DELETE FROM rate_limits WHERE key LIKE 'login:%'`);
}

/** Clear the forgot-password counters (per IP and per email). */
export async function resetPasswordResetLimits() {
  await pool.query(`DELETE FROM rate_limits WHERE key LIKE 'reset:%'`);
}

/** A live password-reset token straight in the database, for a user the form would refuse. */
export async function addResetToken(userId: string) {
  const token = randomToken();
  await pool.query(
    `INSERT INTO auth_tokens (id, user_id, purpose, token_hash, expires_at, updated_at)
     VALUES ($1, $2, 'password_reset', $3, now() + interval '1 hour', now())`,
    [randomUUID(), userId, hashToken(token)],
  );
  return token;
}

/** An admin who has already set up two-factor sign-in; returns the TOTP secret too. */
export async function createTestAdminWith2fa() {
  const admin = await createTestAdmin();
  const secret = generateTotpSecret();
  const key = process.env.AUTH_ENCRYPTION_KEY;
  if (!key) throw new Error("AUTH_ENCRYPTION_KEY missing from .env.local");
  await pool.query(
    `UPDATE users SET totp_secret = $2, totp_enabled_at = now(), updated_at = now() WHERE id = $1`,
    [admin.id, encryptSecret(secret, key)],
  );
  return { ...admin, secret };
}

/** Password, then the 6-digit code; ends on the admin dashboard. */
export async function signInWith2fa(
  page: Page,
  admin: { email: string; password: string; secret: string },
) {
  await page.goto("/login");
  await page.getByLabel("Email").fill(admin.email);
  await page.getByLabel("Password").fill(admin.password);
  await page.getByRole("button", { name: "Sign in" }).click();
  await page.getByLabel("Authentication code").fill(nextCode(admin.secret));
  await page.getByRole("button", { name: "Verify and sign in" }).click();
  await page.waitForURL(/\/admin$/);
}

/** Archive (never delete) a course made by a test, with its batches and syllabus. */
export async function archiveCourseByCode(code: string) {
  const { rows } = await pool.query<{ id: string }>(
    `SELECT id FROM courses WHERE code = $1 AND archived_at IS NULL`,
    [code],
  );
  for (const { id } of rows) {
    await pool.query(
      `UPDATE batches SET archived_at = now(), updated_at = now() WHERE course_id = $1 AND archived_at IS NULL`,
      [id],
    );
    await pool.query(
      `UPDATE syllabus_items SET archived_at = now(), updated_at = now() WHERE course_id = $1 AND archived_at IS NULL`,
      [id],
    );
    await pool.query(
      `UPDATE classes SET archived_at = now(), updated_at = now() WHERE archived_at IS NULL AND batch_id IN (SELECT id FROM batches WHERE course_id = $1)`,
      [id],
    );
    await pool.query(
      `UPDATE notices SET archived_at = now(), updated_at = now() WHERE course_id = $1 AND archived_at IS NULL`,
      [id],
    );
    await pool.query(`UPDATE courses SET archived_at = now(), updated_at = now() WHERE id = $1`, [
      id,
    ]);
  }
}

/** A throwaway class course with one upcoming batch, open for registration. */
export async function createTestCourse(opts: { currency?: string; fee?: string } = {}) {
  const currency = opts.currency ?? "LKR";
  const fee = opts.fee ?? "90000";
  const code = `E3-${Math.random().toString(36).slice(2, 8).toUpperCase()}`;
  const courseId = randomUUID();
  const batchId = randomUUID();
  await pool.query(
    `INSERT INTO courses (id, name, code, currency, default_fee, grouping, type, colour, updated_at)
     VALUES ($1, $2, $3, $4, $5, 'batch', 'standard', 'navy', now())`,
    [courseId, `E2E Course ${code}`, code, currency, fee],
  );
  await pool.query(
    `INSERT INTO batches (id, course_id, code, status, fee, updated_at)
     VALUES ($1, $2, 'B1', 'upcoming', $3, now())`,
    [batchId, courseId, fee],
  );
  return { courseId, batchId, code, batchCode: "B1" };
}

/** Clear registration rate limits shared by local runs. */
export async function resetRegistrationRateLimits() {
  await pool.query(`DELETE FROM rate_limits WHERE key LIKE 'reg:%'`);
}

/** The newest email to an address from the dev outbox (EMAIL_OUTBOX_DIR in playwright.config.ts). */
export async function waitForEmail(to: string, subject: RegExp, timeoutMs = 20_000) {
  const { readFile } = await import("node:fs/promises");
  const file = "test-results/outbox/outbox.jsonl";
  const until = Date.now() + timeoutMs;
  while (Date.now() < until) {
    const text = await readFile(file, "utf8").catch(() => "");
    const hit = text
      .split("\n")
      .filter(Boolean)
      .map((l) => JSON.parse(l) as { to: string; subject: string; text: string })
      .reverse()
      .find((m) => m.to === to && subject.test(m.subject));
    if (hit) return hit;
    await new Promise((r) => setTimeout(r, 500));
  }
  throw new Error(`No email to ${to} matching ${subject}`);
}

/** Archive what a registration test created: the student's user, student, enrolment and registration. */
export async function archiveApplicant(email: string) {
  await pool.query(
    `UPDATE enrolments SET archived_at = now(), updated_at = now()
     WHERE student_id IN (SELECT id FROM students WHERE email = $1) AND archived_at IS NULL`,
    [email],
  );
  await pool.query(
    `UPDATE students SET archived_at = now(), updated_at = now() WHERE email = $1 AND archived_at IS NULL`,
    [email],
  );
  await pool.query(
    `UPDATE registrations SET archived_at = now(), updated_at = now() WHERE email = $1 AND archived_at IS NULL`,
    [email],
  );
  await pool.query(
    `UPDATE users SET archived_at = now(), active = false, updated_at = now() WHERE email = $1 AND archived_at IS NULL`,
    [email],
  );
}

/** page.goto that retries once when the dev server's Fast Refresh reload aborts the first try. */
export async function gotoStable(page: Page, url: string) {
  try {
    await page.goto(url);
  } catch (e) {
    if (!String(e).includes("ERR_ABORTED")) throw e;
    await page.waitForTimeout(1000);
    await page.goto(url);
  }
}

/** A student enrolled in a batch, owing the whole fee, with no payments. */
export async function createTestEnrolment(batchId: string, currency: string, fee: string) {
  const stamp = `${Date.now()}-${Math.random().toString(36).slice(2, 7)}`;
  const userId = randomUUID();
  const studentId = randomUUID();
  const enrolmentId = randomUUID();
  const email = `e2e-student-${stamp}@example.test`;
  const name = `Kamal Test ${stamp.slice(-5)}`;
  await pool.query(
    `INSERT INTO users (id, email, name, role, updated_at) VALUES ($1, $2, $3, 'student', now())`,
    [userId, email, name],
  );
  await pool.query(
    `INSERT INTO students (id, user_id, full_name, email, whatsapp, updated_at)
     VALUES ($1, $2, $3, $4, '+94 77 765 4321', now())`,
    [studentId, userId, name, email],
  );
  await pool.query(
    `INSERT INTO enrolments (id, student_id, batch_id, fee, currency, updated_at)
     VALUES ($1, $2, $3, $4, $5, now())`,
    [enrolmentId, studentId, batchId, fee, currency],
  );
  await pool.query(
    `INSERT INTO instalments (id, enrolment_id, number, label, amount, updated_at)
     VALUES ($1, $2, 1, 'Course fee', $3, now())`,
    [randomUUID(), enrolmentId, fee],
  );
  return { userId, studentId, enrolmentId, email, name };
}

/** A suggested rate in Settings, effective today. Returns its id so the test can archive it. */
export async function setTestRate(
  currency: string,
  rate: string,
  status: "active" | "held" = "active",
) {
  const id = randomUUID();
  await pool.query(
    `INSERT INTO exchange_rates (id, currency, rate_to_lkr, effective_from, status, updated_at)
     VALUES ($1, $2, $3, (now() AT TIME ZONE 'Asia/Colombo')::date, $4::"RateStatus", now())`,
    [id, currency, rate, status],
  );
  return id;
}

export async function archiveRates(ids: string[]) {
  await pool.query(
    `UPDATE exchange_rates SET archived_at = now(), updated_at = now() WHERE id = ANY($1)`,
    [ids],
  );
}

/** Archive the rate a test typed in through Settings. */
export async function archiveRateByValue(currency: string, rate: string) {
  await pool.query(
    `UPDATE exchange_rates SET archived_at = now(), updated_at = now()
      WHERE currency = $1 AND rate_to_lkr = $2 AND archived_at IS NULL`,
    [currency, rate],
  );
}

/** Which currencies are manual (FR-14.3), so a test can put the setting back. */
export async function getManualRates(): Promise<string[]> {
  const { rows } = await pool.query<{ value: { currencies: string[] } }>(
    `SELECT value FROM settings WHERE key = 'manual_rates'`,
  );
  return rows[0]?.value.currencies ?? [];
}

export async function restoreManualRates(currencies: string[]) {
  await pool.query(
    `UPDATE settings SET value = $1::jsonb, updated_at = now() WHERE key = 'manual_rates'`,
    [JSON.stringify({ currencies })],
  );
}

/** A student's own upload, as Phase 6 will create it: pending, not yet counted. */
export async function createPendingUpload(
  enrolmentId: string,
  amount: string,
  currency: string,
  rate: string,
) {
  const id = randomUUID();
  const lkr = (Number(amount) * Number(rate)).toFixed(2);
  await pool.query(
    `INSERT INTO payments (id, enrolment_id, amount, currency, rate_to_lkr, amount_lkr,
       applied_amount, paid_on, method, status, source, updated_at)
     VALUES ($1, $2, $3, $4, $5, $6, $3, CURRENT_DATE, 'Bank transfer', 'pending', 'student', now())`,
    [id, enrolmentId, amount, currency, rate, lkr],
  );
  return id;
}

/** Try to change a confirmed payment's rate straight in the database; returns the error message, if any. */
export async function tryChangeLockedRate(enrolmentId: string, rate: string) {
  try {
    await pool.query(
      `UPDATE payments SET rate_to_lkr = $2 WHERE enrolment_id = $1 AND status = 'confirmed'`,
      [enrolmentId, rate],
    );
    return null;
  } catch (e) {
    return (e as Error).message;
  }
}

/**
 * Phase 5: give a test batch a schedule (starts next Monday, Tue and Sat at
 * 18:30 Sri Lanka time) and a syllabus of `topics` classes.
 */
export async function addTestSchedule(
  courseId: string,
  batchId: string,
  topics: number,
  total: number,
) {
  const now = new Date();
  const monday = new Date(Date.UTC(now.getUTCFullYear(), now.getUTCMonth(), now.getUTCDate()));
  monday.setUTCDate(monday.getUTCDate() + ((8 - monday.getUTCDay()) % 7 || 7));
  await pool.query(
    `UPDATE batches SET start_date = $2, class_days = $4, class_start_time = $5,
       class_end_time = $6, total_classes = $3, updated_at = now() WHERE id = $1`,
    [batchId, monday.toISOString().slice(0, 10), total, ["Tue", "Sat"], "18:30", "20:30"],
  );
  for (let n = 1; n <= topics; n++)
    await pool.query(
      `INSERT INTO syllabus_items (id, course_id, number, topic, updated_at) VALUES ($1, $2, $3, $4, now())`,
      [randomUUID(), courseId, n, `E2E topic ${n}`],
    );
}

/** Notification types a user has received, newest first. */
export async function notificationTypes(userId: string) {
  const { rows } = await pool.query<{ type: string; title: string }>(
    `SELECT type, title FROM notifications WHERE user_id = $1 ORDER BY created_at DESC`,
    [userId],
  );
  return rows;
}

// ---------------------------------------------------------------------------
// Phase 6: student portal
// ---------------------------------------------------------------------------

/** Give a test student a password; returns it. */
export async function setTestPassword(userId: string) {
  const password = `E2e-student-${Math.random().toString(36).slice(2, 10)}`;
  await pool.query(`UPDATE users SET password_hash = $2, updated_at = now() WHERE id = $1`, [
    userId,
    await hash(password),
  ]);
  return password;
}

/** Student sign-in (no 2FA); ends on the portal home. */
export async function signInStudent(page: Page, email: string, password: string) {
  await page.goto("/login");
  await page.getByLabel("Email").fill(email);
  await page.getByLabel("Password").fill(password);
  await page.getByRole("button", { name: "Sign in" }).click();
  await page.waitForURL(/\/portal$/, { waitUntil: "commit" });
}

/** A class straight in the database. `startsAt` null leaves it undated. */
export async function addTestClass(
  batchId: string,
  c: { number: number; topic: string; startsAt: Date | null; meetingLink?: string },
) {
  const id = randomUUID();
  await pool.query(
    `INSERT INTO classes (id, batch_id, number, topic, starts_at, meeting_link, updated_at)
     VALUES ($1, $2, $3, $4, $5, $6, now())`,
    [id, batchId, c.number, c.topic, c.startsAt, c.meetingLink ?? null],
  );
  return id;
}

/**
 * A ready file row (no stored object): enough to test who may open it, since
 * /api/files answers a permitted reader with a redirect to a signed URL.
 */
export async function addTestFile(ownerType: string, ownerId: string, name: string) {
  const id = randomUUID();
  await pool.query(
    `INSERT INTO files (id, owner_type, owner_id, kind, status, storage_key, name, mime, size, updated_at)
     VALUES ($1, $2, $3, 'file', 'ready', $4, $5, 'application/pdf', 1234, now())`,
    [id, ownerType, ownerId, `${ownerType}/e2e/${id}/${name}`, name],
  );
  return id;
}

/** A notice to one batch. */
export async function addTestNotice(courseId: string, batchId: string, title: string) {
  const id = randomUUID();
  await pool.query(
    `INSERT INTO notices (id, audience, course_id, batch_id, title, body, updated_at)
     VALUES ($1, 'batch', $2, $3, $4, 'E2E notice body', now())`,
    [id, courseId, batchId, title],
  );
  return id;
}

export async function setWhatsappGroup(batchId: string, url: string) {
  await pool.query(`UPDATE batches SET whatsapp_group_url = $2, updated_at = now() WHERE id = $1`, [
    batchId,
    url,
  ]);
}

/** A student's payments, newest first. */
export async function paymentsOf(enrolmentId: string) {
  const { rows } = await pool.query<{ id: string; status: string; source: string; amount: string }>(
    `SELECT id, status, source, amount::text FROM payments WHERE enrolment_id = $1 ORDER BY created_at DESC`,
    [enrolmentId],
  );
  return rows;
}

/** Files attached to a record. */
export async function filesOf(ownerType: string, ownerId: string) {
  const { rows } = await pool.query<{ id: string; name: string }>(
    `SELECT id, name FROM files WHERE owner_type = $1 AND owner_id = $2 AND status = 'ready' AND archived_at IS NULL`,
    [ownerType, ownerId],
  );
  return rows;
}

/** Contact details of a student. */
export async function studentContact(studentId: string) {
  const { rows } = await pool.query<{
    whatsapp: string;
    city: string | null;
    country: string | null;
  }>(`SELECT whatsapp, city, country FROM students WHERE id = $1`, [studentId]);
  return rows[0];
}

export async function resetUploadRateLimits() {
  await pool.query(`DELETE FROM rate_limits WHERE key LIKE 'upload:%'`);
}

// ---------------------------------------------------------------------------
// Phase 7: Mock Interview Program and assessments
// ---------------------------------------------------------------------------

/** A throwaway Mock Interview course (SAR, sessions) with one session, S1. */
export async function createTestMockSession() {
  const code = `E7M-${Math.random().toString(36).slice(2, 7).toUpperCase()}`;
  const courseId = randomUUID();
  const batchId = randomUUID();
  await pool.query(
    `INSERT INTO courses (id, name, code, currency, default_fee, grouping, type, colour, mock_prices, updated_at)
     VALUES ($1, $2, $3, 'SAR', '300', 'session', 'mock_interview', 'navy',
             '{"1":"300.00","2":"550.00","3":"750.00"}'::jsonb, now())`,
    [courseId, `E2E Mock Interviews ${code}`, code],
  );
  await pool.query(
    `INSERT INTO batches (id, course_id, code, status, updated_at) VALUES ($1, $2, 'S1', 'running', now())`,
    [batchId, courseId],
  );
  return { courseId, batchId, code, batchCode: "S1" };
}

/** A candidate with a package of mocks and their own time zone. */
export async function createTestCandidate(batchId: string, mockPackage: number, timezone: string) {
  const fee = { 1: "300", 2: "550", 3: "750" }[mockPackage] ?? "750";
  const s = await createTestEnrolment(batchId, "SAR", fee);
  await pool.query(
    `UPDATE students SET timezone = $2, target_role = 'MRICS (APC)', experience_years = 6 WHERE id = $1`,
    [s.studentId, timezone],
  );
  await pool.query(`UPDATE enrolments SET mock_package = $2 WHERE id = $1`, [
    s.enrolmentId,
    mockPackage,
  ]);
  return s;
}

/** A throwaway Advanced QS'ing-style course with assessments and one batch, B1. */
export async function createTestAssessmentCourse() {
  const code = `E7A-${Math.random().toString(36).slice(2, 7).toUpperCase()}`;
  const courseId = randomUUID();
  const batchId = randomUUID();
  await pool.query(
    `INSERT INTO courses (id, name, code, currency, default_fee, grouping, type, colour, has_assessments, module_names, updated_at)
     VALUES ($1, $2, $3, 'LKR', '120000', 'batch', 'standard', 'navy', true,
             ARRAY['Measurement','Estimating','Contracts','Cost planning','Valuations','Final accounts'], now())`,
    [courseId, `E2E Advanced QS ${code}`, code],
  );
  await pool.query(
    `INSERT INTO batches (id, course_id, code, status, fee, updated_at)
     VALUES ($1, $2, 'B1', 'running', '120000', now())`,
    [batchId, courseId],
  );
  return { courseId, batchId, code, batchCode: "B1" };
}

/** Mocks of an enrolment. */
export async function mocksOf(enrolmentId: string) {
  const { rows } = await pool.query<{
    id: string;
    number: number;
    status: string;
    report_sent_at: Date | null;
  }>(
    `SELECT id, number, status, report_sent_at FROM mocks WHERE enrolment_id = $1 AND archived_at IS NULL ORDER BY number`,
    [enrolmentId],
  );
  return rows;
}

/** Submitted versions of an enrolment's work. */
export async function submissionsOf(enrolmentId: string) {
  const { rows } = await pool.query<{ id: string; version: number; mark: string | null }>(
    `SELECT id, version, mark::text FROM submissions WHERE enrolment_id = $1 AND archived_at IS NULL ORDER BY version`,
    [enrolmentId],
  );
  return rows;
}

// ---------------------------------------------------------------------------
// Phase 8: finance
// ---------------------------------------------------------------------------

/** A payment straight in the database, with its locked rate and LKR value. */
export async function addTestPayment(
  enrolmentId: string,
  p: {
    amount: string;
    currency: string;
    rate: string;
    amountLkr: string;
    paidOn: string;
    status?: "confirmed" | "pending";
    confirmedBy: string;
  },
) {
  const confirmed = (p.status ?? "confirmed") === "confirmed";
  await pool.query(
    `INSERT INTO payments (id, enrolment_id, amount, currency, rate_to_lkr, amount_lkr, applied_amount, paid_on, status, source, confirmed_by, confirmed_at, updated_at)
     VALUES ($1, $2, $3, $4, $5, $6, $3, $7, $8, 'admin', $9, $10, now())`,
    [
      randomUUID(),
      enrolmentId,
      p.amount,
      p.currency,
      p.rate,
      p.amountLkr,
      p.paidOn,
      p.status ?? "confirmed",
      confirmed ? p.confirmedBy : null,
      confirmed ? new Date() : null,
    ],
  );
}

export async function addTestRefund(
  enrolmentId: string,
  recordedBy: string,
  r: { amount: string; refundedOn: string },
) {
  await pool.query(
    `INSERT INTO refunds (id, enrolment_id, amount, currency, rate_to_lkr, amount_lkr, applied_amount, refunded_on, reason, recorded_by, updated_at)
     VALUES ($1, $2, $3, 'LKR', 1, $3, $3, $4, 'E2E refund', $5, now())`,
    [randomUUID(), enrolmentId, r.amount, r.refundedOn, recordedBy],
  );
}

/** The saved tax rate setting (or null), so a test can put it back. */
export async function getTaxSetting() {
  const { rows } = await pool.query<{ value: unknown; archived_at: Date | null }>(
    `SELECT value, archived_at FROM settings WHERE key = 'tax_rate'`,
  );
  return rows[0] ?? null;
}

export async function setTaxSetting(value: unknown | null) {
  if (value === null) {
    await pool.query(`DELETE FROM settings WHERE key = 'tax_rate'`).catch(async () => {
      await pool.query(
        `UPDATE settings SET archived_at = now(), updated_at = now() WHERE key = 'tax_rate'`,
      );
    });
    return;
  }
  await pool.query(
    `INSERT INTO settings (id, key, value, updated_at) VALUES ($1, 'tax_rate', $2::jsonb, now())
     ON CONFLICT (key) DO UPDATE SET value = EXCLUDED.value, archived_at = NULL, updated_at = now()`,
    [randomUUID(), JSON.stringify(value)],
  );
}

/** Expenses in one month of a year. */
export async function expensesIn(year: number, month: number) {
  const { rows } = await pool.query<{ id: string; description: string; amount_lkr: string }>(
    `SELECT id, description, amount_lkr::text FROM expenses
      WHERE archived_at IS NULL AND EXTRACT(YEAR FROM date) = $1 AND EXTRACT(MONTH FROM date) = $2`,
    [year, month],
  );
  return rows;
}

export async function archiveExpensesIn(year: number) {
  await pool.query(
    `UPDATE expenses SET archived_at = now(), updated_at = now()
      WHERE archived_at IS NULL AND EXTRACT(YEAR FROM date) = $1`,
    [year],
  );
}

/** Try to change a saved expense's rate: the trigger should refuse (NFR-5.2). */
export async function tryChangeExpenseRate(id: string, rate: string) {
  try {
    await pool.query(`UPDATE expenses SET rate_to_lkr = $2 WHERE id = $1`, [id, rate]);
    return "changed";
  } catch (e) {
    return (e as Error).message;
  }
}

/** Whether a course, its batches and their enrolments are archived (course delete). */
export async function courseArchiveState(courseId: string) {
  const { rows } = await pool.query<{ course: boolean; batches: string; enrolments: string }>(
    `SELECT (SELECT archived_at IS NOT NULL FROM courses WHERE id = $1) AS course,
            (SELECT count(*) FROM batches WHERE course_id = $1 AND archived_at IS NULL) AS batches,
            (SELECT count(*) FROM enrolments en JOIN batches b ON b.id = en.batch_id
              WHERE b.course_id = $1 AND en.archived_at IS NULL) AS enrolments`,
    [courseId],
  );
  const r = rows[0]!;
  return {
    courseArchived: r.course,
    liveBatches: Number(r.batches),
    liveEnrolments: Number(r.enrolments),
  };
}

/** An in-app notification for a user (bell tests). */
export async function addTestNotification(
  userId: string,
  n: { type: string; title: string; body?: string; link?: string },
) {
  const id = randomUUID();
  await pool.query(
    `INSERT INTO notifications (id, user_id, type, title, body, link, updated_at)
     VALUES ($1, $2, $3, $4, $5, $6, now())`,
    [id, userId, n.type, n.title, n.body ?? null, n.link ?? null],
  );
  return id;
}

/** Read and archived state of one notification. */
export async function notificationState(id: string) {
  const { rows } = await pool.query<{ read: boolean; archived: boolean }>(
    `SELECT read_at IS NOT NULL AS read, archived_at IS NOT NULL AS archived FROM notifications WHERE id = $1`,
    [id],
  );
  return rows[0];
}

/** Give a test student an ID number (admin-only field, NFR-1.7). */
export async function setStudentIdNumber(studentId: string, idNumber: string) {
  await pool.query(
    `UPDATE students SET id_type = 'nic', id_number = $2, city = 'Kandy', updated_at = now() WHERE id = $1`,
    [studentId, idNumber],
  );
}

/** How many audit rows still mention a value anywhere in their snapshots. */
export async function auditMentions(text: string) {
  const { rows } = await pool.query<{ n: number }>(
    `SELECT count(*)::int AS n FROM audit_log
      WHERE strpos(lower(coalesce(before::text,'') || coalesce(after::text,'')), lower($1)) > 0`,
    [text],
  );
  return rows[0]?.n ?? 0;
}

/** Student, account and money state after an erasure. */
export async function erasureState(studentId: string) {
  const { rows } = await pool.query(
    `SELECT s.full_name, s.email, s.id_number, s.whatsapp, s.erased_at IS NOT NULL AS erased,
            u.email AS user_email, u.active, u.password_hash IS NULL AS no_password,
            (SELECT count(*)::int FROM enrolments e WHERE e.student_id = s.id AND e.archived_at IS NULL) AS enrolments,
            (SELECT count(*)::int FROM payments p JOIN enrolments e ON e.id = p.enrolment_id
              WHERE e.student_id = s.id AND p.status = 'confirmed' AND p.archived_at IS NULL) AS payments
       FROM students s JOIN users u ON u.id = s.user_id WHERE s.id = $1`,
    [studentId],
  );
  return rows[0];
}

/** Try to rewrite an audit row outside an erasure: the trigger must refuse. */
export async function tryEditAuditLog() {
  try {
    await pool.query(
      `UPDATE audit_log SET after = '{}'::jsonb WHERE id = (SELECT id FROM audit_log LIMIT 1)`,
    );
    return "changed";
  } catch (e) {
    return (e as Error).message;
  }
}

/** An audit row naming a value, as a failed sign-in or an admin edit would leave. */
export async function addAuditMention(entityId: string, after: Record<string, string>) {
  await pool.query(
    `INSERT INTO audit_log (id, action, entity, entity_id, after) VALUES ($1, 'e2e_seed', 'User', $2, $3)`,
    [randomUUID(), entityId, JSON.stringify(after)],
  );
}

/** Codes of test courses still live, e.g. after an interrupted run. */
export async function liveTestCourseCodes() {
  const { rows } = await pool.query<{ code: string }>(
    `SELECT code FROM courses WHERE name LIKE 'E2E %' AND archived_at IS NULL`,
  );
  return rows.map((r) => r.code);
}

// ---------------------------------------------------------------------------
// Insights (FR-2.7)
// ---------------------------------------------------------------------------

/** Backdate a test enrolment, set its due date `daysLate` ago and the student's source. */
export async function setInsightFacts(
  e: { enrolmentId: string; studentId: string },
  f: { createdAt: string; source?: string; daysLate?: number },
) {
  await pool.query(`UPDATE enrolments SET created_at = $2 WHERE id = $1`, [
    e.enrolmentId,
    f.createdAt,
  ]);
  await pool.query(`UPDATE students SET heard_from = $2 WHERE id = $1`, [
    e.studentId,
    f.source ?? null,
  ]);
  if (f.daysLate !== undefined)
    await pool.query(
      `UPDATE instalments SET due_date = (now() AT TIME ZONE 'Asia/Colombo')::date - $2::int
        WHERE enrolment_id = $1`,
      [e.enrolmentId, f.daysLate],
    );
}

export async function addTestRegistration(
  course: { courseId: string; batchId: string },
  status: "new" | "approved" | "rejected",
  createdAt: string,
) {
  await pool.query(
    `INSERT INTO registrations (id, course_id, batch_id, email, full_name, answers, draft_key, status, created_at, reject_reason, updated_at)
     VALUES ($1, $2, $3, $7, 'E2E Insights', '{}', $4, $5, $6, $8, now())`,
    [
      randomUUID(),
      course.courseId,
      course.batchId,
      randomUUID(),
      status,
      createdAt,
      `e2e-insights-${randomUUID()}@example.test`, // one live application per email and batch
      status === "rejected" ? "E2E" : null,
    ],
  );
}

/** An LKR expense of a course. Returns its id for archiveExpense(). */
export async function addTestExpense(
  courseId: string,
  e: { date: string; amount: string; recordedBy: string },
) {
  const id = randomUUID();
  await pool.query(
    `INSERT INTO expenses (id, date, category, description, amount, currency, rate_to_lkr, amount_lkr, course_id, recorded_by, updated_at)
     VALUES ($1, $2, 'Rent', 'E2E insights', $3, 'LKR', 1, $3, $4, $5, now())`,
    [id, e.date, e.amount, courseId, e.recordedBy],
  );
  return id;
}

export async function archiveExpense(id: string) {
  await pool.query(`UPDATE expenses SET archived_at = now(), updated_at = now() WHERE id = $1`, [
    id,
  ]);
}
