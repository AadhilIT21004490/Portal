import { expect, test } from "@playwright/test";
import {
  archiveCourseByCode,
  archiveUser,
  createTestAdminWith2fa,
  createTestCourse,
  createTestEnrolment,
  gotoStable,
  resetSignInRateLimits,
  signInWith2fa,
} from "./helpers";

test.beforeEach(resetSignInRateLimits);

test("tables number, search, sort and page 20 entries at a time (NFR-2.4)", async ({ page }) => {
  const admin = await createTestAdminWith2fa();
  const course = await createTestCourse({ fee: "1000" });
  const students: Awaited<ReturnType<typeof createTestEnrolment>>[] = [];
  try {
    for (let i = 0; i < 22; i++)
      students.push(await createTestEnrolment(course.batchId, "LKR", String(1000 + i)));
    const byName = [...students].sort((a, b) => a.name.localeCompare(b.name));
    await page.setViewportSize({ width: 1440, height: 900 });
    await signInWith2fa(page, admin);

    // Loaded rows: the batch's students.
    await gotoStable(page, `/admin/courses/${course.courseId}/${course.batchId}/students`);
    const roster = page.getByRole("table", { name: /students in B1/ });
    const rows = roster.locator("tbody tr");
    await expect(rows).toHaveCount(20);
    await expect(page.getByText("Showing 20 of 22 entries")).toBeVisible();
    await expect(roster.locator("tfoot")).toBeVisible();
    await page.getByRole("button", { name: "Page 2" }).click();
    await expect(rows).toHaveCount(2);
    await expect(rows.first().getByRole("cell").first()).toHaveText("21");

    await page.getByRole("button", { name: /^Sort by/ }).click();
    await page.getByRole("menuitem", { name: "Balance (LKR) (high to low)" }).click();
    await expect(rows.first()).toContainText("1,021.00");
    await expect(rows.first().getByRole("cell").first()).toHaveText("1");

    await page.getByRole("searchbox").fill(students[3]!.email);
    await expect(rows).toHaveCount(1);
    await expect(page.getByText("Showing 1 entry")).toBeVisible();
    // Totals are of the whole batch, so they step aside during a search.
    await expect(roster.locator("tfoot")).toHaveCount(0);
    await page.getByRole("searchbox").fill("nobody at all");
    await expect(page.getByText("Nothing matches your search.")).toBeVisible();

    // Paged in the database: all students, filtered to the course.
    await gotoStable(page, `/admin/students?course=${course.courseId}`);
    const all = page.getByRole("table", { name: "Students" }).locator("tbody tr");
    await expect(all).toHaveCount(20);
    await page.getByRole("link", { name: "Page 2" }).click();
    await page.waitForURL(/page=2/);
    await expect(all).toHaveCount(2);
    await expect(all.last()).toContainText(byName[21]!.name);
    await expect(all.last().getByRole("cell").first()).toHaveText("22");

    await page.getByRole("button", { name: /^Sort by/ }).click();
    await page.getByRole("menuitem", { name: "Name (Z to A)" }).click();
    await page.waitForURL(/sort=name_desc/);
    await expect(all.first()).toContainText(byName[21]!.name);

    // The search keeps the course filter and the order, and reaches every page.
    await page.getByRole("searchbox").fill(students[5]!.email);
    await page.getByRole("searchbox").press("Enter");
    await page.waitForURL(/q=/);
    expect(page.url()).toContain(`course=${course.courseId}`);
    expect(page.url()).toContain("sort=name_desc");
    await expect(all).toHaveCount(1);

    await page.setViewportSize({ width: 360, height: 740 });
    const batch = `/admin/courses/${course.courseId}/${course.batchId}`;
    for (const path of [
      "/admin/students",
      `/admin/students/${students[0]!.studentId}`,
      "/admin/registrations",
      "/admin/payments",
      "/admin/refunds",
      "/admin/finance",
      "/admin/expenses",
      "/admin/insights",
      "/admin/users",
      "/admin/audit",
      "/admin/settings/exchange-rates",
      `${batch}/students`,
      `${batch}/payments`,
    ]) {
      await gotoStable(page, path);
      const width = await page.evaluate(() => document.documentElement.scrollWidth);
      expect.soft(width, path).toBeLessThanOrEqual(360);
    }
  } finally {
    await archiveCourseByCode(course.code);
    for (const s of students) await archiveUser(s.userId);
    await archiveUser(admin.id);
  }
});
