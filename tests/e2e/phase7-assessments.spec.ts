import { expect, test, type Page } from "@playwright/test";
import {
  archiveCourseByCode,
  archiveUser,
  createTestAdminWith2fa,
  createTestAssessmentCourse,
  createTestCourse,
  createTestEnrolment,
  filesOf,
  gotoStable,
  resetSignInRateLimits,
  resetUploadRateLimits,
  setTestPassword,
  signInStudent,
  signInWith2fa,
  submissionsOf,
  waitForEmail,
} from "./helpers";

/**
 * Advanced QS'ing assessments (FR-11.1 to FR-11.3, FR-15.9): ACL sets Module 1
 * and its paper; a student submits late on a phone, then a second version;
 * ACL marks it and the student sees the mark and feedback. Another student
 * cannot open the paper or the work (NFR-1.3).
 */

test.beforeEach(async () => {
  await resetSignInRateLimits();
  await resetUploadRateLimits();
});

const PDF = Buffer.from("%PDF-1.4\n% e2e\n%%EOF\n");
const yesterday = () => new Date(Date.now() - 36 * 3600_000).toISOString().slice(0, 10);

async function fitsPhone(page: Page) {
  const width = await page.evaluate(() => document.documentElement.scrollWidth);
  expect(width, `${page.url()} is ${width}px wide`).toBeLessThanOrEqual(360);
}

test("module assessment: late submission, a second version, marked with feedback (FR-11.1 to FR-11.3, FR-15.9)", async ({
  page,
  browser,
}) => {
  test.setTimeout(300_000);
  const course = await createTestAssessmentCourse();
  const student = await createTestEnrolment(course.batchId, "LKR", "120000");
  const password = await setTestPassword(student.userId);
  const otherCourse = await createTestCourse();
  const other = await createTestEnrolment(otherCourse.batchId, "LKR", "90000");
  const otherPassword = await setTestPassword(other.userId);
  const admin = await createTestAdminWith2fa();
  const base = `/admin/courses/${course.courseId}/${course.batchId}`;
  const phone = await browser.newContext({ viewport: { width: 360, height: 780 } });
  const p = await phone.newPage();
  try {
    await signInWith2fa(page, admin);

    // 1. Six modules from the course's module names; set Module 1 and its paper (FR-11.1).
    await gotoStable(page, `${base}/assessments`);
    await expect(page.getByRole("group", { name: /^Module \d: / })).toHaveCount(6);
    const module1 = page.getByRole("group", { name: "Module 1: Measurement" });
    await module1.getByRole("button", { name: "Edit Module 1" }).click();
    const dialog = page.getByRole("dialog");
    await dialog.getByLabel("Instructions").fill("Take off the substructure from the drawings.");
    await dialog.getByLabel("Due date", { exact: true }).fill(yesterday());
    await dialog.getByLabel("Total marks").fill("50");
    await dialog.getByRole("button", { name: "Save" }).click();
    await expect(page.getByText("Assessment saved")).toBeVisible();
    await module1.locator('input[type="file"]').setInputFiles({
      name: "module-1-paper.pdf",
      mimeType: "application/pdf",
      buffer: PDF,
    });
    await expect(page.getByText("Uploaded to Module 1")).toBeVisible();
    await expect(module1).toContainText("module-1-paper.pdf");

    // 2. The student opens the brief and submits late, on a phone (FR-15.9, FR-11.2).
    await signInStudent(p, student.email, password);
    await gotoStable(p, "/portal/assessments");
    const mine = p.getByRole("group", { name: "Module 1" });
    await expect(mine).toContainText("Measurement");
    await expect(mine).toContainText("Overdue");
    const paperHref = await mine
      .getByRole("link", { name: "module-1-paper.pdf", exact: true })
      .getAttribute("href");
    expect((await p.request.get(paperHref!, { maxRedirects: 0 })).status()).toBeLessThan(400);
    await fitsPhone(p);
    const submit = async (name: string, button: string) => {
      await mine.locator('input[type="file"]').setInputFiles({
        name,
        mimeType: "application/pdf",
        buffer: PDF,
      });
      await expect(mine.getByRole("list", { name: "Attached work for Module 1" })).toContainText(
        name,
      );
      await mine.getByRole("button", { name: button, exact: true }).click();
    };
    await submit("my-takeoff-v1.pdf", "Submit");
    await expect(p.getByText("Submitted (after the due date)")).toBeVisible();
    await expect(mine).toContainText("Submitted");
    await expect(mine).toContainText("Late");

    // A new version, until it is marked; every version is kept.
    await mine.getByText("Submit a new version").click();
    await submit("my-takeoff-v2.pdf", "Submit new version");
    await expect(p.getByText("Version 2 submitted")).toBeVisible();
    expect(await submissionsOf(student.enrolmentId)).toHaveLength(2);
    await fitsPhone(p);

    // 3. ACL is alerted, sees both versions with the late flag, and marks (FR-2.4, FR-11.3).
    await gotoStable(page, "/admin");
    await expect(
      page.getByRole("link", { name: `1 assessment submission to mark · ${course.code} B1` }),
    ).toBeVisible();
    await gotoStable(page, `${base}/assessments`);
    await page
      .getByRole("button", { name: `Module 1 for ${student.name}: Submitted, late` })
      .click();
    const work = page.getByRole("dialog");
    await expect(work.getByRole("region", { name: "Version 2" })).toContainText(
      "my-takeoff-v2.pdf",
    );
    await expect(work.getByRole("region", { name: "Version 1" })).toContainText(
      "my-takeoff-v1.pdf",
    );
    await work.getByLabel("Mark (out of 50)").fill("60");
    await work.getByRole("button", { name: "Mark Module 1" }).click();
    await expect(work.getByRole("alert")).toContainText("cannot be more than 50");
    await work.getByLabel("Mark (out of 50)").fill("42.5");
    await work.getByLabel("Feedback").fill("Good take-off; check the excavation depths.");
    await work.getByRole("button", { name: "Mark Module 1" }).click();
    await expect(page.getByText("Marked. The student was told")).toBeVisible();
    await waitForEmail(student.email, /Module 1: Measurement has been marked/);

    // 4. The student sees the mark and feedback; no more versions (FR-15.9).
    await gotoStable(p, "/portal/assessments");
    await expect(mine).toContainText("Mark: 42.5 / 50");
    await expect(mine).toContainText("check the excavation depths");
    await expect(mine.getByText("Submit a new version")).toHaveCount(0);
    await fitsPhone(p);

    // 5. Another student cannot open the paper or the work: "not found" (NFR-1.3).
    await phone.clearCookies();
    await signInStudent(p, other.email, otherPassword);
    expect((await p.request.get(paperHref!, { maxRedirects: 0 })).status()).toBe(404);
    const [v2] = (await submissionsOf(student.enrolmentId)).slice(-1);
    const [workFile] = await filesOf("submission_file", v2!.id);
    expect((await p.request.get(`/api/files/${workFile!.id}`, { maxRedirects: 0 })).status()).toBe(
      404,
    );
    await gotoStable(p, "/portal/assessments");
    await expect(p.getByText("You have no module assessments right now.")).toBeVisible();
  } finally {
    await phone.close();
    await archiveCourseByCode(course.code);
    await archiveCourseByCode(otherCourse.code);
    await archiveUser(admin.id);
    await archiveUser(student.userId);
    await archiveUser(other.userId);
  }
});
