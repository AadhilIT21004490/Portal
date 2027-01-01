import { expect, test } from "@playwright/test";
import {
  addTestExpense,
  addTestPayment,
  addTestRegistration,
  archiveCourseByCode,
  archiveExpense,
  archiveUser,
  createTestAdminWith2fa,
  createTestCourse,
  createTestEnrolment,
  resetSignInRateLimits,
  setInsightFacts,
  signInWith2fa,
} from "./helpers";

test.beforeEach(resetSignInRateLimits);

test("the six KPIs match hand-worked figures for a course and year (FR-2.7)", async ({ page }) => {
  const year = new Date().getUTCFullYear() - 1;
  const admin = await createTestAdminWith2fa();
  const course = await createTestCourse({ fee: "100000" });
  const users: string[] = [];
  let expense: string | undefined;
  try {
    const enrol = async (facts: Parameters<typeof setInsightFacts>[1]) => {
      const e = await createTestEnrolment(course.batchId, "LKR", "100000");
      users.push(e.userId);
      await setInsightFacts(e, facts);
      return e;
    };
    // 00:30 on 1 January in Sri Lanka, still the year before in UTC.
    const a = await enrol({ createdAt: `${year - 1}-12-31T19:00:00Z`, source: "Facebook" });
    const b = await enrol({
      createdAt: `${year}-05-10T06:00:00Z`,
      source: "LinkedIn",
      daysLate: 45,
    });
    const c = await enrol({ createdAt: `${year}-05-20T06:00:00Z`, daysLate: 10 });
    const pay = (id: string, amount: string, paidOn: string, status?: "pending") =>
      addTestPayment(id, {
        amount,
        currency: "LKR",
        rate: "1",
        amountLkr: amount,
        paidOn,
        status,
        confirmedBy: admin.id,
      });
    await pay(a.enrolmentId, "100000", `${year}-03-01`);
    await pay(b.enrolmentId, "40000", `${year}-06-01`);
    await pay(c.enrolmentId, "100000", `${year}-06-02`, "pending"); // never counts
    for (const s of ["approved", "approved", "approved", "rejected"] as const)
      await addTestRegistration(course, s, `${year}-04-10T06:00:00Z`);
    expense = await addTestExpense(course.courseId, {
      date: `${year}-04-15`,
      amount: "35000",
      recordedBy: admin.id,
    });

    await page.setViewportSize({ width: 1440, height: 900 });
    await signInWith2fa(page, admin);
    await page.getByRole("link", { name: "Insights" }).click();
    await page.waitForURL(/\/admin\/insights$/);
    await page.locator("select[name=year]").selectOption(String(year));
    await page.locator("select[name=course]").selectOption(course.courseId);
    await page.getByRole("button", { name: "Show", exact: true }).click();
    await page.waitForURL(/course=/);

    const key = page.getByRole("region", { name: "Key figures" });
    // Fees 300,000; still owed 60,000 + 100,000; so 140,000 of 300,000 is in.
    await expect(key).toContainText("46.7%");
    await expect(key).toContainText("LKR 160,000.00 still to collect");
    await expect(key).toContainText("2 students");
    await expect(key).toContainText(`3 more than ${year - 1}`);
    await expect(key).toContainText("3 of 4, 0 waiting");
    await expect(key).toContainText("1 of 3 students");
    // Income 140,000 less 35,000 of expenses.
    await expect(key).toContainText("LKR 105,000.00 profit before tax");
    await expect(key.getByText("75%", { exact: true }).first()).toBeVisible();

    const overdue = page.getByRole("region", { name: "Overdue by age" });
    await expect(overdue.getByRole("listitem").first()).toContainText(b.name);
    await expect(overdue.getByRole("listitem").first()).toContainText("45 days late");
    // Nothing is over 60 days late, so only two ages have a bar.
    await expect(overdue.locator(".recharts-bar-rectangle")).toHaveCount(2);
    await expect(
      page.getByRole("table", { name: `Students and income by source, ${year}` }),
    ).toContainText("Facebook1 new student100,000.0033.3%");

    const people = page.getByRole("region", { name: "Registrations and enrolments", exact: true });
    await people.getByText("Show the numbers").click();
    await expect(people.getByRole("row", { name: "Jan 0 1" })).toBeVisible();
    await expect(people.getByRole("row", { name: "May 0 2" })).toBeVisible();

    const [download] = await Promise.all([
      page.waitForEvent("download"),
      page.getByRole("link", { name: "Excel" }).click(),
    ]);
    expect(download.suggestedFilename()).toContain(`acl-insights-${year}-${course.code}`);

    for (const width of [600, 360]) {
      await page.setViewportSize({ width, height: 740 });
      const scroll = await page.evaluate(() => document.documentElement.scrollWidth);
      expect(scroll).toBeLessThanOrEqual(width);
    }
  } finally {
    if (expense) await archiveExpense(expense);
    await archiveCourseByCode(course.code);
    for (const u of [...users, admin.id]) await archiveUser(u);
  }
});
