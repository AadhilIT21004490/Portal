import { expect, test } from "@playwright/test";
import {
  archiveApplicant,
  archiveCourseByCode,
  archiveRates,
  archiveUser,
  createPendingUpload,
  createTestAdminWith2fa,
  createTestCourse,
  createTestEnrolment,
  gotoStable,
  resetSignInRateLimits,
  setTestRate,
  signInWith2fa,
  tryChangeLockedRate,
} from "./helpers";

/**
 * Phase 4 exit check (docs/SPEC.md B6): an SAR payment is recorded, its rate
 * stays locked after a Settings rate change, a student upload stays out of
 * Paid until confirmed, and the totals match in every view.
 */

test.beforeEach(resetSignInRateLimits);

test("SAR payment locks its rate; uploads count only once confirmed; totals agree (FR-7.2, FR-7.3, FR-7.6, FR-7.7, NFR-5.2)", async ({
  page,
}) => {
  test.setTimeout(240_000);
  const course = await createTestCourse({ currency: "SAR", fee: "1000" });
  const student = await createTestEnrolment(course.batchId, "SAR", "1000");
  const admin = await createTestAdminWith2fa();
  const rates = [await setTestRate("SAR", "81")];
  const batchBase = `/admin/courses/${course.courseId}/${course.batchId}`;
  try {
    await signInWith2fa(page, admin);

    // 1. Record SAR 500 at 80.50 (the form suggests today's 81 from Settings).
    await gotoStable(page, `/admin/students/${student.studentId}`);
    await page.getByRole("button", { name: "Record payment" }).click();
    const dialog = page.getByRole("dialog");
    await expect(dialog.getByLabel("1 SAR in LKR")).toHaveValue("81.000000");
    await dialog.getByLabel("Amount paid").fill("500");
    await dialog.getByLabel("1 SAR in LKR").fill("80.50");
    await dialog.getByRole("button", { name: "Save payment" }).click();
    await expect(page.getByText("Attach the receipt")).toBeVisible();
    await page.getByRole("button", { name: "Done" }).click();
    await expect(page.getByText("@ 80.5000 = LKR 40,250.00").first()).toBeVisible();

    // 2. Settings changes the SAR rate: the payment keeps its locked rate.
    rates.push(await setTestRate("SAR", "90"));
    await page.reload();
    await expect(page.getByText("@ 80.5000 = LKR 40,250.00").first()).toBeVisible();
    // The database itself refuses a change without the logged override (NFR-5.2).
    expect(await tryChangeLockedRate(student.enrolmentId, "99")).toContain("locked");

    // 3. A student upload of SAR 200 is pending: not counted as paid.
    await createPendingUpload(student.enrolmentId, "200", "SAR", "90");
    await page.reload();
    await expect(page.getByText("1 upload awaiting check")).toBeVisible();
    await expect(page.getByText("SAR 500.00").first()).toBeVisible();
    await expect(page.getByText("SAR 700.00")).toHaveCount(0);

    await gotoStable(page, `${batchBase}/payments`);
    await expect(page.getByText("Awaiting check").first()).toBeVisible();
    await expect(page.getByText("SAR 500.00").first()).toBeVisible();

    // 4. ACL confirms it (rate from Settings, now 90): it counts from now on.
    await page.getByRole("button", { name: "Confirm", exact: true }).first().click();
    const confirm = page.getByRole("dialog");
    await expect(confirm.getByLabel("1 SAR in LKR")).toHaveValue("90.000000");
    await confirm.getByRole("button", { name: "Confirm payment" }).click();
    await expect(page.getByText("Confirmed. The student has been told.")).toBeVisible();

    // 5. The same totals everywhere: paid SAR 700, outstanding SAR 300.
    await page.reload();
    await expect(page.getByText("SAR 700.00").first()).toBeVisible();
    await expect(page.getByText("SAR 300.00").first()).toBeVisible();

    await gotoStable(page, `${batchBase}/students`);
    const totals = page.locator("tfoot");
    await expect(totals).toContainText("700.00");
    await expect(totals).toContainText("300.00");

    await gotoStable(page, `/admin/students/${student.studentId}`);
    await expect(page.getByText("SAR 700.00").first()).toBeVisible();
    await expect(page.getByText("SAR 300.00").first()).toBeVisible();

    await gotoStable(page, `/admin/courses/${course.courseId}`);
    await expect(page.getByText("SAR 700.00").first()).toBeVisible();
    await expect(page.getByText("SAR 300.00").first()).toBeVisible();

    // All payments for this batch: LKR received = 500 × 80.50 + 200 × 90.
    await gotoStable(page, `/admin/payments?batch=${course.batchId}`);
    await expect(page.getByText("58,250.00").first()).toBeVisible();
    await expect(page.getByText("SAR 700.00").first()).toBeVisible();
  } finally {
    await archiveRates(rates);
    await archiveApplicant(student.email);
    await archiveUser(admin.id);
    await archiveCourseByCode(course.code);
  }
});
