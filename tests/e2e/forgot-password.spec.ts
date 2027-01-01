import { expect, test, type Page } from "@playwright/test";
import {
  addResetToken,
  archiveCourseByCode,
  archiveUser,
  countAudit,
  createTestAdmin,
  createTestCourse,
  createTestEnrolment,
  resetPasswordResetLimits,
  resetSignInRateLimits,
  setTestPassword,
  signInStudent,
  waitForEmail,
} from "./helpers";

test.beforeEach(async () => {
  await resetSignInRateLimits();
  await resetPasswordResetLimits();
});

const SENT = /If that email belongs to a student account/;

async function askForLink(page: Page, email: string) {
  await page.goto("/login");
  await page.getByRole("link", { name: "Student? Reset a forgotten password" }).click();
  await page.waitForURL(/\/forgot-password$/);
  await page.getByLabel("Email").fill(email);
  await page.getByRole("button", { name: "Send reset link" }).click();
  await expect(page.getByText(SENT)).toBeVisible();
}

test("a student resets a forgotten password from an emailed link (FR-1.1)", async ({ page }) => {
  const course = await createTestCourse();
  const student = await createTestEnrolment(course.batchId, "LKR", "1000.00");
  try {
    await setTestPassword(student.userId);
    await askForLink(page, student.email);
    const mail = await waitForEmail(student.email, /Reset your ACL Academy password/);
    const link = new URL(mail.text.match(/https?:\/\/\S+reset-password\?token=\S+/)![0]);
    const path = link.pathname + link.search;

    await page.goto(path);
    await page.getByLabel("New password").fill("Brand-new-pass-1");
    await page.getByLabel("Confirm password").fill("Brand-new-pass-1");
    await page.getByRole("button", { name: "Save password" }).click();
    await page.waitForURL(/\/login\?done=reset$/);

    // One use only.
    await page.goto(path);
    await expect(page.getByRole("heading", { name: "Link expired" })).toBeVisible();
    await signInStudent(page, student.email, "Brand-new-pass-1");
  } finally {
    await archiveUser(student.userId);
    await archiveCourseByCode(course.code);
  }
});

test("an admin gets the same reply but no reset link (D-9)", async ({ page }) => {
  const admin = await createTestAdmin();
  try {
    await askForLink(page, admin.email);
    expect(await countAudit(admin.id, "password_reset_requested")).toBe(0);
    await expect(waitForEmail(admin.email, /./, 2_000)).rejects.toThrow("No email");

    // Even a live reset token does not work for an admin.
    await page.goto(`/reset-password?token=${await addResetToken(admin.id)}`);
    await expect(page.getByRole("heading", { name: "Link expired" })).toBeVisible();
  } finally {
    await archiveUser(admin.id);
  }
});
