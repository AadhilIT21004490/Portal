import { expect, test } from "@playwright/test";
import {
  addTestClass,
  addTestFile,
  addTestNotice,
  archiveApplicant,
  archiveCourseByCode,
  createTestCourse,
  createTestEnrolment,
  filesOf,
  gotoStable,
  paymentsOf,
  resetSignInRateLimits,
  resetUploadRateLimits,
  setTestPassword,
  setWhatsappGroup,
  signInStudent,
  studentContact,
} from "./helpers";

/**
 * Phase 6 exit check (docs/SPEC.md B6): a student completes every portal task
 * on a 360 px phone: home, classes and materials, payments, Pay & upload,
 * notices, and profile (phone, location, password).
 */

test.use({ viewport: { width: 360, height: 740 }, isMobile: true, hasTouch: true });
test.beforeEach(async () => {
  await resetSignInRateLimits();
  await resetUploadRateLimits();
});

const PNG = Buffer.from(
  "iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAYAAAAfFcSJAAAADUlEQVR42mNk+M9QDwADhgGAWjR9awAAAABJRU5ErkJggg==",
  "base64",
);
const DAY = 24 * 3600_000;
const TEAMS = "https://teams.microsoft.com/l/meetup-join/e2e-class-02";

/** Nothing on the page is wider than the 360 px screen (no sideways scrolling). */
async function fitsPhone(page: import("@playwright/test").Page) {
  const width = await page.evaluate(() => document.documentElement.scrollWidth);
  expect(width, `${page.url()} is ${width}px wide`).toBeLessThanOrEqual(360);
}

test("a student does every portal task on a 360 px phone (FR-15.1 to FR-15.6, FR-15.10)", async ({
  page,
}) => {
  test.setTimeout(240_000);
  const course = await createTestCourse();
  const student = await createTestEnrolment(course.batchId, "LKR", "90000");
  const password = await setTestPassword(student.userId);
  await setWhatsappGroup(course.batchId, "https://chat.whatsapp.com/E2eGroupInvite");
  const class1 = await addTestClass(course.batchId, {
    number: 1,
    topic: "E2E topic 1",
    startsAt: new Date(Date.now() - 7 * DAY),
  });
  await addTestFile("class_material", class1, "class-01-slides.pdf");
  await addTestClass(course.batchId, {
    number: 2,
    topic: "E2E topic 2",
    startsAt: new Date(Date.now() + 2 * DAY),
    meetingLink: TEAMS,
  });
  await addTestNotice(course.courseId, course.batchId, "E2E portal notice");
  try {
    await signInStudent(page, student.email, password);

    // Home: next class with Join, progress, money, WhatsApp group, notices (FR-15.1).
    await expect(page.getByText("Class 02: E2E topic 2")).toBeVisible();
    await expect(page.getByRole("link", { name: "Join" })).toHaveAttribute("href", TEAMS);
    await expect(page.getByText("1 of 2")).toBeVisible();
    await expect(page.getByRole("link", { name: "WhatsApp group" })).toBeVisible();
    await expect(page.getByText("E2E portal notice")).toBeVisible();
    await fitsPhone(page);

    // My classes: "Ready to view" materials that open (FR-15.2).
    await gotoStable(page, "/portal/classes");
    const c1 = page.getByRole("article", { name: "Class 01" });
    await expect(c1).toContainText("Completed");
    await c1.getByText("Ready to view · 1 file").click();
    const link = c1.getByRole("link", { name: "class-01-slides.pdf", exact: true });
    await expect(link).toBeVisible();
    const open = await page.request.get((await link.getAttribute("href"))!, { maxRedirects: 0 });
    expect([302, 303, 307]).toContain(open.status());
    await expect(page.getByRole("article", { name: "Class 02" })).toContainText("Upcoming");
    await fitsPhone(page);

    // My payments, then Pay & upload with a receipt (FR-15.3, FR-15.4).
    await gotoStable(page, "/portal/payments");
    await expect(page.getByText("LKR 90,000.00").first()).toBeVisible();
    await page.getByRole("link", { name: "Pay & upload" }).click();
    await page.waitForURL(/\/portal\/payments\/upload/, { waitUntil: "commit" });
    // Any amount towards the fee (FR-7.1); the balance due is shown as a hint.
    await expect(page.getByText("Balance due: LKR 90,000.00").first()).toBeVisible();
    await page.getByLabel("Amount paid").fill("45,000");
    await fitsPhone(page);
    await page.getByLabel("Bank name").fill("Bank of Ceylon");
    await page.getByLabel("Receipt or reference number").fill("E2E-REF-1");
    await page.locator('[data-slot="receipts"] input[type="file"]').setInputFiles({
      name: "receipt.png",
      mimeType: "image/png",
      buffer: PNG,
    });
    await expect(page.getByRole("list", { name: "Attached receipts" })).toContainText(
      "receipt.png",
    );
    await page.getByRole("button", { name: "Send for checking" }).click();
    await page.waitForURL(/\/portal\/payments$/, { waitUntil: "commit" });
    await expect(page.getByText("1 upload is awaiting")).toBeVisible();
    await expect(page.getByText("Awaiting check")).toBeVisible();
    // Pending never counts as paid (FR-7.7): outstanding is still the full fee.
    await expect(page.getByText("LKR 0.00").first()).toBeVisible();
    const [payment] = await paymentsOf(student.enrolmentId);
    expect(payment).toMatchObject({ status: "pending", source: "student", amount: "45000.00" });
    expect(await filesOf("payment_receipt", payment!.id)).toHaveLength(1);
    await fitsPhone(page);

    // Notices (FR-15.6).
    await gotoStable(page, "/portal/notices");
    await expect(page.getByText("E2E portal notice")).toBeVisible();
    await fitsPhone(page);

    // Profile: phone and location, then password (FR-15.10).
    await gotoStable(page, "/portal/profile");
    await fitsPhone(page);
    await page.getByLabel("WhatsApp number").fill("+94 71 222 3333");
    await page.getByLabel("Country").selectOption("Sri Lanka");
    await page.getByLabel("City").fill("Kandy");
    await page.getByRole("button", { name: "Save details" }).click();
    await expect(page.getByText("Your details are saved")).toBeVisible();
    expect(await studentContact(student.studentId)).toMatchObject({
      whatsapp: "+94 71 222 3333",
      city: "Kandy",
      country: "Sri Lanka",
    });

    const newPassword = `${password}-new`;
    await page.getByLabel("Current password").fill(password);
    await page.getByLabel("New password", { exact: true }).fill(newPassword);
    await page.getByLabel("Confirm new password").fill(newPassword);
    await page.getByRole("button", { name: "Change password" }).click();
    await page.waitForURL(/\/login/, { waitUntil: "commit" });
    await signInStudent(page, student.email, newPassword);
    await expect(page.getByText("Next up")).toBeVisible();
  } finally {
    await archiveApplicant(student.email);
    await archiveCourseByCode(course.code);
  }
});
