import { expect, test, type Page } from "@playwright/test";
import {
  archiveCourseByCode,
  archiveUser,
  createTestAdminWith2fa,
  createTestCandidate,
  createTestMockSession,
  gotoStable,
  mocksOf,
  notificationTypes,
  resetSignInRateLimits,
  setTestPassword,
  signInStudent,
  signInWith2fa,
  waitForEmail,
} from "./helpers";

/**
 * Phase 7 exit check (docs/SPEC.md B6): a candidate books 3 mocks, and a
 * report left unsent for more than 3 days shows as Overdue. Then the report
 * is sent and a score sheet shared, and the candidate sees their mocks in
 * their own time zone on a phone (FR-10.2 to FR-10.7, FR-15.8, FR-2.4, FR-2.6).
 */

test.beforeEach(resetSignInRateLimits);

const PDF = Buffer.from("%PDF-1.4\n% e2e report\n%%EOF\n");

/** A calendar date n days from today, "YYYY-MM-DD". */
const daysFromNow = (n: number) =>
  new Date(Date.now() + n * 24 * 3600_000).toISOString().slice(0, 10);

async function fitsPhone(page: Page) {
  const width = await page.evaluate(() => document.documentElement.scrollWidth);
  expect(width, `${page.url()} is ${width}px wide`).toBeLessThanOrEqual(360);
}

test("a candidate books 3 mocks; an unsent report over 3 days old is Overdue (FR-10.2 to FR-10.7, FR-15.8)", async ({
  page,
  browser,
}) => {
  test.setTimeout(300_000);
  const session = await createTestMockSession();
  const cand = await createTestCandidate(session.batchId, 3, "Asia/Dubai");
  const password = await setTestPassword(cand.userId);
  const admin = await createTestAdminWith2fa();
  const base = `/admin/courses/${session.courseId}/${session.batchId}`;
  try {
    await signInWith2fa(page, admin);

    // 1. Book Mock 1 (held 6 days ago), Mock 2 and Mock 3 (ahead) (FR-10.3).
    await gotoStable(page, `${base}/schedule`);
    const who = page.getByRole("region", { name: cand.name });
    const book = async (
      n: number,
      v: { date: string; time: string; status?: string; teams?: string },
    ) => {
      await who.getByRole("button", { name: `Book Mock ${n} for ${cand.name}` }).click();
      const dialog = page.getByRole("dialog");
      await dialog.getByLabel("Date", { exact: true }).fill(v.date);
      await dialog.getByLabel("Time", { exact: true }).fill(v.time);
      await dialog.getByLabel("Interview type").fill("APC final assessment");
      await dialog.getByLabel("Interviewer").fill("E2E Interviewer");
      if (v.status) await dialog.getByLabel("Status").selectOption(v.status);
      if (v.teams) await dialog.getByLabel("Microsoft Teams link").fill(v.teams);
      await dialog.getByRole("button", { name: "Book" }).click();
      await expect(page.getByText(`Mock ${n} saved`).first()).toBeVisible();
      await expect(dialog).toBeHidden();
    };
    await book(1, { date: daysFromNow(-6), time: "10:00", status: "Completed" });
    await book(2, {
      date: daysFromNow(7),
      time: "18:30",
      teams: "https://teams.microsoft.com/l/meetup-join/e2e-mock-2",
    });
    await book(3, { date: daysFromNow(14), time: "18:30" });
    await expect(page.getByText("3 of 3")).toBeVisible();
    const slot = (n: number) => page.getByRole("group", { name: `Mock ${n} for ${cand.name}` });
    await expect(slot(1)).toContainText("Completed");
    await expect(slot(1)).toContainText("Report overdue");
    await expect(slot(2)).toContainText("Scheduled");
    // Sri Lanka time, and the candidate's own zone (NFR-5.4): 18:30 Colombo is 17:00 in Dubai.
    await expect(slot(2)).toContainText("6:30 PM");
    await expect(slot(2)).toContainText("5:00 PM (Asia/Dubai)");
    expect(await mocksOf(cand.enrolmentId)).toHaveLength(3);
    const told = (await notificationTypes(cand.userId)).map((n) => n.type);
    expect(told.filter((t) => t === "mock_scheduled")).toHaveLength(2);

    // 2. The candidate list shows Mock 1/2/3 dates and report status (FR-10.2).
    await gotoStable(page, `${base}/candidates`);
    await expect(page.getByText("Report overdue").first()).toBeVisible();

    // 3. Unsent for more than 3 days: Overdue on Interview reports and the dashboard (FR-10.4, FR-2.4).
    await gotoStable(page, `${base}/reports`);
    const overdue = page.locator("section#overdue");
    await expect(overdue).toContainText(cand.name);
    await expect(overdue).toContainText("Mock 1");
    await gotoStable(page, "/admin");
    await expect(
      page.getByRole("link", { name: `1 mock report overdue · ${session.code} S1` }),
    ).toBeVisible();
    // Coming up: the next mocks (FR-2.6).
    await expect(page.getByRole("list", { name: "Coming up in the next 14 days" })).toContainText(
      `Mock 2 · ${cand.name}`,
    );

    // 4. Uploading the report marks it Sent and tells the candidate (FR-10.4, FR-17.2).
    await gotoStable(page, `${base}/reports`);
    await overdue.locator('input[type="file"]').first().setInputFiles({
      name: "mock-1-report.pdf",
      mimeType: "application/pdf",
      buffer: PDF,
    });
    await expect(page.getByText("Mock 1 report sent to the candidate")).toBeVisible();
    await expect(page.locator("section#sent")).toContainText(cand.name);
    await expect(overdue).toContainText("No overdue reports.");
    expect((await mocksOf(cand.enrolmentId))[0]!.report_sent_at).not.toBeNull();
    await waitForEmail(cand.email, /Your Mock 1 report is ready/);

    // 5. Score sheet, shared with the candidate (FR-10.7).
    await page
      .locator("section#sent")
      .getByRole("button", { name: `Score sheet for Mock 1 · ${cand.name}` })
      .click();
    const dialog = page.getByRole("dialog");
    for (const [label, v] of [
      ["Technical QS knowledge", "7"],
      ["Measurement & BOQ", "6"],
      ["Contracts & commercial", "8"],
      ["Communication", "9"],
      ["Confidence & presentation", "5"],
    ] as const)
      await dialog.getByLabel(label).fill(v);
    await dialog.getByLabel("Strengths").fill("Clear on NEC options");
    await dialog.getByLabel("Areas to improve").fill("Slow down on measurement answers");
    await dialog.getByLabel("Recommendation").selectOption("Nearly ready");
    await dialog.getByLabel("Share with candidate").check();
    await dialog.getByRole("button", { name: "Save" }).click();
    await expect(page.getByText("Score sheet saved and shared with the candidate")).toBeVisible();
    await expect(page.locator("section#sent")).toContainText("Score 35/50");
    await expect(page.getByRole("table", { name: `Score progress of ${cand.name}` })).toBeVisible();

    // 6. The candidate on a 360 px phone (FR-15.8, FR-15.1).
    const phone = await browser.newContext({ viewport: { width: 360, height: 780 } });
    const p = await phone.newPage();
    try {
      await signInStudent(p, cand.email, password);
      await expect(p.getByText("Mock 2: APC final assessment")).toBeVisible();
      await expect(p.getByText("your time (Asia/Dubai)")).toBeVisible();
      await fitsPhone(p);

      await gotoStable(p, "/portal/mocks");
      const mine = (n: number) => p.getByRole("group", { name: `Mock ${n}` });
      await expect(mine(1)).toContainText("Your report");
      const report = mine(1).getByRole("link", { name: "mock-1-report.pdf", exact: true });
      await expect(report).toBeVisible();
      const href = await report.getAttribute("href");
      const res = await p.request.get(href!, { maxRedirects: 0 });
      expect(res.status(), "the candidate may open their report").toBeLessThan(400);
      await expect(mine(1)).toContainText("35 / 50");
      await expect(mine(1)).toContainText("Nearly ready");
      await expect(mine(2).getByRole("link", { name: "Join" })).toBeVisible();
      await expect(mine(2)).toContainText("(Asia/Dubai)");
      await expect(mine(3)).toContainText("Scheduled");
      await fitsPhone(p);
    } finally {
      await phone.close();
    }
  } finally {
    await archiveCourseByCode(session.code);
    await archiveUser(admin.id);
    await archiveUser(cand.userId);
  }
});
