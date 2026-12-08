import { devices, expect, test } from "@playwright/test";
import {
  archiveApplicant,
  archiveCourseByCode,
  archiveUser,
  createTestAdminWith2fa,
  createTestCourse,
  gotoStable,
  resetRegistrationRateLimits,
  resetSignInRateLimits,
  signInWith2fa,
  waitForEmail,
} from "./helpers";

/**
 * Phase 3 exit check (docs/SPEC.md B6): an applicant registers on a phone,
 * ACL approves, and the student receives sign-in details and signs in.
 */

test.beforeEach(async () => {
  await resetSignInRateLimits();
  await resetRegistrationRateLimits();
});

const PNG = Buffer.from(
  "iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAYAAAAfFcSJAAAADUlEQVR42mNk+M9QDwADhgGAWjR9awAAAABJRU5ErkJggg==",
  "base64",
);

test("register on a phone, approve, receive sign-in and sign in (FR-16.x, FR-12.1, FR-12.2, FR-1.2)", async ({
  browser,
}) => {
  // Two browsers and about ten pages, each compiled on first visit by the dev server.
  test.setTimeout(240_000);
  const course = await createTestCourse();
  const stamp = Date.now().toString(36);
  const email = `e2e-applicant-${stamp}@example.test`;
  const name = `Nimal Test ${stamp}`;
  const admin = await createTestAdminWith2fa();
  const phone = await browser.newContext({ ...devices["Pixel 7"] });
  const desk = await browser.newContext();
  try {
    // 1. The applicant fills the five steps on a phone.
    const p = await phone.newPage();
    await gotoStable(p, `/register/${course.code.toLowerCase()}/b1`);
    await expect(p.getByText("Step 1 of 5")).toBeVisible();

    // Next is blocked until the step is valid (FR-16.2).
    await p.getByRole("button", { name: "Next", exact: true }).click();
    await expect(p.getByText("Step 1 of 5")).toBeVisible();
    await expect(p.getByText("Enter a valid email address")).toBeVisible();

    await p.getByLabel("Full name (as on your ID)").fill(name);
    await p.getByLabel("Email").fill(email);
    await p.getByLabel("WhatsApp number").fill("+94 77 123 4567");
    await p.getByLabel("Country").fill("Sri Lanka");
    await p.getByLabel("City").fill("Kandy");
    await p.getByRole("button", { name: "Next", exact: true }).click();

    await expect(p.getByText("Step 2 of 5")).toBeVisible();
    await p.getByLabel("ID type").selectOption("lk_nic");
    await p.getByLabel("ID number").fill("199012345678");
    await p.getByRole("button", { name: "Next", exact: true }).click();

    await expect(p.getByText("Step 3 of 5")).toBeVisible();
    await p.getByLabel("Are you working or studying?").selectOption("working");
    await p.getByLabel("Highest qualification").selectOption({ index: 1 });
    await p.getByLabel("How did you hear about ACL?").selectOption("Facebook");
    await p.getByRole("button", { name: "Next", exact: true }).click();

    await expect(p.getByText("Step 4 of 5")).toBeVisible();
    await p.getByLabel("Amount paid").fill("45,000");
    await p.getByLabel("Payment date").fill("2026-12-01");
    await p.getByLabel("How did you pay?").selectOption("Bank transfer");
    await p.getByLabel("Bank name").fill("Bank of Ceylon");
    await p.locator('[data-slot="receipts"] input[type="file"]').setInputFiles({
      name: "receipt.png",
      mimeType: "image/png",
      buffer: PNG,
    });
    await expect(p.getByRole("button", { name: "Remove receipt.png" })).toBeVisible({
      timeout: 30_000,
    });
    await p.getByRole("button", { name: "Next", exact: true }).click();

    await expect(p.getByText("Step 5 of 5")).toBeVisible();
    await p.getByText("The details I have given are correct.").click();
    await p.getByText("I have read and accept the terms and refund policy.").click();
    await p.getByText(/I agree that ACL Academy stores my details/).click();
    await p.getByRole("button", { name: "Submit registration" }).click();
    await expect(p.getByText("Thank you, your registration is in")).toBeVisible({
      timeout: 30_000,
    });
    await waitForEmail(email, /We received your registration/);

    // 2. ACL approves it from the inbox.
    const a = await desk.newPage();
    await signInWith2fa(a, admin);
    await gotoStable(a, "/admin/registrations");
    await a.getByRole("link", { name }).first().click();
    await expect(a.getByRole("heading", { level: 1, name })).toBeVisible();
    await expect(a.getByText("receipt.png")).toBeVisible();
    await a.getByRole("button", { name: "Approve and send access" }).click();
    await expect(a.getByText(/approved/i).first()).toBeVisible({ timeout: 30_000 });

    // The student appears in the batch list with the payment counted (FR-4.1).
    await gotoStable(a, `/admin/courses/${course.courseId}/${course.batchId}/students`);
    await expect(a.getByRole("link", { name }).first()).toBeVisible();
    await expect(a.getByText("45,000.00").first()).toBeVisible();

    // Export (FR-4.6): CSV holds the student; Excel downloads.
    const csv = await a.request.get(`/api/exports/batch/${course.batchId}?format=csv`);
    expect(csv.status()).toBe(200);
    const csvText = await csv.text();
    expect(csvText).toContain(name);
    expect(csvText).toContain("45000.00");
    const xlsx = await a.request.get(`/api/exports/batch/${course.batchId}?format=xlsx`);
    expect(xlsx.status()).toBe(200);
    expect(xlsx.headers()["content-type"]).toContain("spreadsheetml");

    // Search (FR-4.4) finds them by phone; the profile shows the enrolment (FR-4.3).
    await gotoStable(a, "/admin/students?q=771234567");
    await a.getByRole("link", { name }).first().click();
    await expect(a.getByRole("heading", { level: 1, name })).toBeVisible();
    await expect(a.getByText(`E2E Course ${course.code} · B1`)).toBeVisible();

    // 3. The student gets the sign-in email, sets a password and signs in.
    const mail = await waitForEmail(email, /portal access/i);
    const link = /https?:\/\/\S+\/set-password\?token=[\w-]+/.exec(mail.text)?.[0];
    expect(link, "set-password link in the email").toBeTruthy();
    const path = new URL(link!).pathname + new URL(link!).search;
    await gotoStable(p, path);
    const password = `Student-pass-${stamp}`;
    await p.getByLabel("New password").fill(password);
    await p.getByLabel("Confirm password").fill(password);
    await p.getByRole("button", { name: "Save password" }).click();
    // "commit": a dev-server reload can delay the load event indefinitely.
    await p.waitForURL(/\/login/, { waitUntil: "commit" });
    await p.getByLabel("Email").fill(email);
    await p.getByLabel("Password").fill(password);
    await p.getByRole("button", { name: "Sign in" }).click();
    await p.waitForURL(/\/portal/, { waitUntil: "commit" });
    await expect(p.getByText("Welcome back")).toBeVisible();
    await expect(
      p.getByRole("heading", { level: 2, name: new RegExp(`E2E Course ${course.code}`) }),
    ).toBeVisible();
  } finally {
    await phone.close();
    await desk.close();
    await archiveApplicant(email);
    await archiveUser(admin.id);
    await archiveCourseByCode(course.code);
  }
});
