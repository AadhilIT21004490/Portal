import { randomUUID } from "node:crypto";
import { hash } from "@node-rs/argon2";
import { config } from "dotenv";
import { Pool } from "pg";
import type { Page } from "@playwright/test";
import { encryptSecret } from "../../src/server/auth/crypto";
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
    await pool.query(`UPDATE courses SET archived_at = now(), updated_at = now() WHERE id = $1`, [
      id,
    ]);
  }
}

/** A throwaway class course with one upcoming batch, open for registration. */
export async function createTestCourse() {
  const code = `E3-${Math.random().toString(36).slice(2, 8).toUpperCase()}`;
  const courseId = randomUUID();
  const batchId = randomUUID();
  await pool.query(
    `INSERT INTO courses (id, name, code, currency, default_fee, default_plan, plans_allowed, grouping, type, colour, updated_at)
     VALUES ($1, $2, $3, 'LKR', 90000, 2, ARRAY[1,2,3], 'batch', 'standard', 'navy', now())`,
    [courseId, `E2E Course ${code}`, code],
  );
  await pool.query(
    `INSERT INTO batches (id, course_id, code, status, fee, default_plan, updated_at)
     VALUES ($1, $2, 'B1', 'upcoming', 90000, 2, now())`,
    [batchId, courseId],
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
