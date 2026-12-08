import { expect, test } from "@playwright/test";
import {
  addTestPayment,
  archiveCourseByCode,
  archiveUser,
  countAudit,
  courseArchiveState,
  createTestAdminWith2fa,
  createTestCourse,
  createTestEnrolment,
  gotoStable,
  resetSignInRateLimits,
  signInWith2fa,
} from "./helpers";

test.beforeEach(resetSignInRateLimits);

test("an admin deletes a course with a student after typing its code (NFR-5.3)", async ({
  page,
}) => {
  const admin = await createTestAdminWith2fa();
  const course = await createTestCourse();
  try {
    const student = await createTestEnrolment(course.batchId, "LKR", "90000");
    await addTestPayment(student.enrolmentId, {
      amount: "45000.00",
      currency: "LKR",
      rate: "1",
      amountLkr: "45000.00",
      paidOn: "2026-01-10",
      confirmedBy: admin.id,
    });

    await signInWith2fa(page, admin);
    await gotoStable(page, `/admin/courses/${course.courseId}`);
    await page.getByRole("button", { name: "Delete course" }).click();

    const dialog = page.getByRole("dialog");
    await expect(dialog).toContainText("1 batch and 1 student enrolment");
    await expect(dialog).toContainText("1 confirmed payment leaves Finance");
    const confirm = dialog.getByRole("button", { name: "Delete course" });
    await expect(confirm).toBeDisabled();
    await dialog.getByLabel(/to confirm/).fill("WRONG");
    await expect(confirm).toBeDisabled();
    await dialog.getByLabel(/to confirm/).fill(course.code.toLowerCase());
    await confirm.click();

    await page.waitForURL(/\/admin$/);
    await expect(page.getByText(`E2E Course ${course.code}`)).toHaveCount(0);
    expect(await courseArchiveState(course.courseId)).toEqual({
      courseArchived: true,
      liveBatches: 0,
      liveEnrolments: 0,
    });
    expect(await countAudit(course.courseId, "course_delete")).toBe(1);

    // The deleted course is gone: its page is a 404.
    const res = await page.goto(`/admin/courses/${course.courseId}`);
    expect(res?.status()).toBe(404);
  } finally {
    await archiveCourseByCode(course.code);
    await archiveUser(admin.id);
  }
});
