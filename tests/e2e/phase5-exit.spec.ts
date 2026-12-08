import { expect, test } from "@playwright/test";
import {
  addTestSchedule,
  archiveApplicant,
  archiveCourseByCode,
  archiveUser,
  createTestAdminWith2fa,
  createTestCourse,
  createTestEnrolment,
  gotoStable,
  notificationTypes,
  resetSignInRateLimits,
  signInWith2fa,
  waitForEmail,
} from "./helpers";

/**
 * Phase 5 exit check (docs/SPEC.md B6): ACL uploads materials to Class 03 and
 * reschedules Class 04, and the batch is notified. Also: an upload to an empty
 * slot creates the class, and a batch notice is posted and emailed.
 */

test.beforeEach(resetSignInRateLimits);

const PDF = Buffer.from("%PDF-1.4\n% e2e\n%%EOF\n");

/** A date three weeks ahead as "YYYY-MM-DD". */
function threeWeeksAhead() {
  const d = new Date(Date.now() + 21 * 24 * 3600_000);
  return d.toISOString().slice(0, 10);
}

test("materials on Class 03, Class 04 rescheduled, the batch notified (FR-5.1 to FR-5.4, FR-9.1, FR-9.2)", async ({
  page,
}) => {
  test.setTimeout(240_000);
  const course = await createTestCourse();
  await addTestSchedule(course.courseId, course.batchId, 4, 6);
  const student = await createTestEnrolment(course.batchId, "LKR", "90000");
  const admin = await createTestAdminWith2fa();
  const base = `/admin/courses/${course.courseId}/${course.batchId}`;
  try {
    await signInWith2fa(page, admin);

    // 1. The calendar fills from the syllabus, dated from the batch schedule (FR-5.1).
    await gotoStable(page, `${base}/classes`);
    await page.getByRole("button", { name: "Add 4 from syllabus" }).click();
    await expect(page.getByText("4 classes added from the syllabus")).toBeVisible();
    const card = (n: string) =>
      page.locator("article").filter({ has: page.getByRole("heading", { name: `Class ${n}` }) });
    await expect(card("03")).toContainText("E2E topic 3");
    await expect(card("03")).toContainText("6:30 PM");
    await expect(card("05")).toContainText("Empty slot");

    // 2. Upload materials to Class 03 (FR-5.2).
    await card("03")
      .getByRole("button", { name: /Materials \(0\)/ })
      .click();
    await card("03").locator('input[type="file"]').setInputFiles({
      name: "class-03-slides.pdf",
      mimeType: "application/pdf",
      buffer: PDF,
    });
    await expect(page.getByText("Uploaded to Class 03")).toBeVisible();
    await expect(card("03")).toContainText("Ready to view · 1 file");

    // 3. Dropping a file on empty slot 06 creates the class, undated (FR-5.3).
    await card("06").locator('input[type="file"]').setInputFiles({
      name: "class-06-notes.pdf",
      mimeType: "application/pdf",
      buffer: PDF,
    });
    await expect(page.getByText("Uploaded to Class 06")).toBeVisible();
    await expect(card("06")).toContainText("Ready to view · 1 file");
    await expect(card("06")).toContainText("Date not set");

    // 4. Reschedule Class 04; the batch is told in the portal and by email (FR-5.4).
    await card("04").getByRole("button", { name: "Reschedule Class 04" }).click();
    const dialog = page.getByRole("dialog");
    await dialog.getByLabel("Date").fill(threeWeeksAhead());
    await dialog.getByLabel("Start time").fill("19:00");
    await expect(dialog.getByLabel("Tell the students")).toBeChecked();
    await dialog.getByRole("button", { name: "Reschedule", exact: true }).click();
    await expect(page.getByText("1 student notified in the portal and by email")).toBeVisible();
    await expect(card("04")).toContainText("Rescheduled");
    await expect(card("04")).toContainText("7:00 PM");

    const notes = await notificationTypes(student.userId);
    expect(notes.some((n) => n.type === "class_rescheduled" && n.title.includes("Class 04"))).toBe(
      true,
    );
    const email = await waitForEmail(student.email, /Class 04 .*has moved to/);
    expect(email.text).toContain("7:00 PM");

    // 5. A notice to the batch, also emailed (FR-9.1, FR-9.2).
    await gotoStable(page, `${base}/notices`);
    await page.getByRole("button", { name: "Post notice" }).click();
    const post = page.getByRole("dialog");
    await post.getByLabel("Title", { exact: true }).fill("E2E holiday notice");
    await post.getByLabel("Notice", { exact: true }).fill("No class this Saturday.");
    await post.getByLabel("Also email it to the students").check();
    await post.getByRole("button", { name: "Post notice" }).click();
    await expect(page.getByText("Posted to 1 student; emails are on their way")).toBeVisible();
    await page.getByRole("button", { name: "Done" }).click();
    await expect(page.getByText("E2E holiday notice")).toBeVisible();
    await waitForEmail(student.email, /New notice: E2E holiday notice/);
    expect((await notificationTypes(student.userId)).some((n) => n.type === "notice")).toBe(true);
  } finally {
    await archiveApplicant(student.email);
    await archiveUser(admin.id);
    await archiveCourseByCode(course.code);
  }
});
