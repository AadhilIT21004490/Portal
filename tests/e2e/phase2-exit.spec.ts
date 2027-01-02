import { expect, test } from "@playwright/test";
import {
  archiveCourseByCode,
  archiveUser,
  createTestAdminWith2fa,
  resetSignInRateLimits,
  signInWith2fa,
} from "./helpers";

/**
 * Phase 2 exit check (docs/SPEC.md B6): the dashboard shows the four launch
 * course tiles and opens each batch workspace. Needs `npm run db:seed`.
 */

test.beforeEach(resetSignInRateLimits);

const LAUNCH = [
  { name: "QS Practice", groups: ["B11", "B12"], first: "Student details", assessments: false },
  { name: "Advanced QS'ing", groups: ["A3"], first: "Student details", assessments: true },
  {
    name: "Applied AI for Quantity Surveyors and Construction Professionals",
    groups: ["AI-1"],
    first: "Student details",
    assessments: false,
  },
  {
    name: "Mock Interview Program",
    groups: ["Nov 2025 APC", "May 2026 APC", "Nov 2026 APC"],
    first: "Candidate details",
    assessments: false,
  },
];

test("dashboard shows the four course tiles and opens each batch workspace (FR-2.1, FR-3.1, FR-3.2)", async ({
  page,
}) => {
  const admin = await createTestAdminWith2fa();
  try {
    await signInWith2fa(page, admin);
    const courses = page.getByRole("region", { name: "Courses" });

    for (const c of LAUNCH) {
      await expect(courses.getByRole("link", { name: new RegExp(c.name) })).toBeVisible();
    }

    for (const c of LAUNCH) {
      await page.goto("/admin");
      await courses.getByRole("link", { name: new RegExp(c.name) }).click();
      await expect(page.getByRole("heading", { level: 1, name: c.name })).toBeVisible();

      for (const code of c.groups) {
        await page.getByRole("link", { name: new RegExp(`^${code}`) }).click();
        await expect(page.getByRole("heading", { level: 1, name: code })).toBeVisible();
        const nav = page.getByRole("navigation", { name: "Workspace" });
        await expect(nav.getByRole("link", { name: c.first })).toHaveAttribute(
          "aria-current",
          "page",
        );
        await expect(nav.getByRole("link", { name: "Assessments" })).toHaveCount(
          c.assessments ? 1 : 0,
        );
        await nav.getByRole("link", { name: /settings$/ }).click();
        await expect(page.getByText("Changes are recorded in the audit log.")).toBeVisible();
        await page.getByRole("link", { name: c.name }).first().click();
        await expect(page.getByRole("heading", { level: 1, name: c.name })).toBeVisible();
      }
    }
  } finally {
    await archiveUser(admin.id);
  }
});

test("admin adds a course, its syllabus with a material, and a batch (FR-2.5, FR-3.3, FR-3.4, FR-5.2)", async ({
  page,
}) => {
  const admin = await createTestAdminWith2fa();
  const code = `E2E${Date.now().toString().slice(-6)}`;
  const name = `E2E Course ${code}`;
  try {
    await signInWith2fa(page, admin);

    // Add course.
    await page.getByRole("link", { name: "Add course" }).click();
    await page.getByLabel("Course name").fill(name);
    await page.getByLabel("Code").fill(code.toLowerCase());
    await page.getByLabel("Default course fee").fill("abc");
    await page.getByRole("button", { name: "Add course" }).click();
    await expect(page.getByText("Enter the fee as an amount")).toBeVisible();
    await expect(page.getByLabel("Course name")).toHaveValue(name);
    await page.getByLabel("Default course fee").fill("45,000");
    await page.getByRole("button", { name: "Add course" }).click();
    await expect(page.getByRole("heading", { level: 1, name })).toBeVisible();
    await expect(page.getByText("LKR 0.00").first()).toBeVisible();

    // Syllabus: paste two topics, then upload a file to class 01.
    await page.getByRole("link", { name: /Syllabus/ }).click();
    await page.getByRole("button", { name: "Add several" }).click();
    await page.getByLabel("Topics", { exact: true }).fill("1. Introduction\n2. Measurement");
    await page.getByRole("button", { name: "Add topics" }).click();
    await expect(page.getByText("Measurement")).toBeVisible();
    await page.getByRole("button", { name: /files for class 01/ }).click();
    await page.locator('input[type="file"]').setInputFiles({
      name: "class-01-slides.pdf",
      mimeType: "application/pdf",
      buffer: Buffer.from("%PDF-1.4\n% e2e\n%%EOF\n"),
    });
    await expect(page.getByRole("link", { name: /class-01-slides\.pdf/ })).toBeVisible({
      timeout: 30_000,
    });

    // Add a batch; total classes is pre-filled from the syllabus.
    await page.getByRole("link", { name }).first().click();
    await page.getByRole("button", { name: "Add batch" }).click();
    const dialog = page.getByRole("dialog");
    await dialog.getByLabel("Batch code").fill("T1");
    await expect(dialog.getByLabel("Total classes")).toHaveValue("2");
    await dialog.getByLabel("Start date").fill("2027-01-10");
    await dialog.getByLabel("End date").fill("2027-04-25");
    await dialog.getByLabel("Sat").check();
    await dialog.getByLabel("Class starts").fill("18:30");
    await dialog.getByLabel("Class ends").fill("20:30");
    await dialog.getByRole("button", { name: "Add batch" }).click();
    await expect(dialog).toBeHidden();

    // Open it, check its settings, then close it.
    await page.getByRole("link", { name: /^T1/ }).click();
    await page
      .getByRole("navigation", { name: "Workspace" })
      .getByRole("link", { name: "Batch settings" })
      .click();
    await expect(page.getByText("10 Jan 2027")).toBeVisible();
    await expect(page.getByText("6:30 PM – 8:30 PM")).toBeVisible();
    await expect(page.getByText("LKR 45,000.00")).toBeVisible();
    await page.getByRole("button", { name: "Close batch" }).click();
    await page.getByRole("dialog").getByRole("button", { name: "Close batch" }).click();
    await expect(page.getByText("Completed").first()).toBeVisible();

    // The audit log has the new course.
    await page.goto("/admin/audit?entity=Course");
    await expect(page.getByRole("cell", { name: admin.name }).first()).toBeVisible();
  } finally {
    await archiveCourseByCode(code);
    await archiveUser(admin.id);
  }
});
