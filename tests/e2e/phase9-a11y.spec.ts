import AxeBuilder from "@axe-core/playwright";
import { expect, test, type Page } from "@playwright/test";
import {
  archiveCourseByCode,
  archiveUser,
  createTestAdminWith2fa,
  createTestCourse,
  createTestEnrolment,
  gotoStable,
  resetSignInRateLimits,
  setTestPassword,
  signInStudent,
  signInWith2fa,
} from "./helpers";

/** NFR-4.3: WCAG 2.1 AA on the main pages, checked with axe-core. */

test.beforeEach(resetSignInRateLimits);

async function audit(page: Page, path: string) {
  await gotoStable(page, path);
  const r = await new AxeBuilder({ page })
    .withTags(["wcag2a", "wcag2aa", "wcag21a", "wcag21aa"])
    // The dev-only environment banner is not part of the product.
    .exclude("[data-env-banner]")
    .analyze();
  return r.violations.map(
    (v) =>
      `${path} · ${v.id} (${v.impact}): ${v.help} → ${v.nodes
        .slice(0, 3)
        .map((n) => n.target.join(" "))
        .join(" | ")}`,
  );
}

test("public, student and admin pages pass WCAG 2.1 AA checks (NFR-4.3)", async ({
  page,
  browser,
}) => {
  test.setTimeout(300_000);
  const found: string[] = [];
  for (const p of ["/login", "/forgot-password", "/register"])
    found.push(...(await audit(page, p)));

  const admin = await createTestAdminWith2fa();
  const course = await createTestCourse();
  try {
    found.push(...(await audit(page, `/register/${course.code.toLowerCase()}/b1`)));
    const st = await createTestEnrolment(course.batchId, "LKR", "90000");
    const pw = await setTestPassword(st.userId);

    const sctx = await browser.newContext();
    const sp = await sctx.newPage();
    await signInStudent(sp, st.email, pw);
    for (const p of [
      "/portal",
      "/portal/classes",
      "/portal/payments",
      "/portal/notices",
      "/portal/profile",
    ])
      found.push(...(await audit(sp, p)));
    await sp.setViewportSize({ width: 360, height: 740 });
    found.push(...(await audit(sp, "/portal")));
    await sctx.close();

    await signInWith2fa(page, admin);
    for (const p of [
      "/admin",
      "/admin/insights",
      "/admin/registrations",
      "/admin/students",
      `/admin/students/${st.studentId}`,
      "/admin/payments",
      "/admin/finance",
      "/admin/expenses",
      "/admin/refunds",
      "/admin/audit",
      "/admin/users",
      "/admin/notices",
      "/admin/settings",
      "/admin/settings/exchange-rates",
      `/admin/courses/${course.courseId}`,
      `/admin/courses/${course.courseId}/${course.batchId}/students`,
      `/admin/courses/${course.courseId}/${course.batchId}/classes`,
      `/admin/courses/${course.courseId}/${course.batchId}/payments`,
      "/account",
    ])
      found.push(...(await audit(page, p)));
  } finally {
    await archiveCourseByCode(course.code);
    await archiveUser(admin.id);
  }
  console.log(found.join("\n"));
  expect(found).toEqual([]);
});
