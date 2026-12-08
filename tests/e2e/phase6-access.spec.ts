import { expect, test } from "@playwright/test";
import {
  addTestClass,
  addTestFile,
  addTestNotice,
  archiveApplicant,
  archiveCourseByCode,
  archiveUser,
  createPendingUpload,
  createTestAdminWith2fa,
  createTestCourse,
  createTestEnrolment,
  gotoStable,
  resetSignInRateLimits,
  setTestPassword,
  signInStudent,
  signInWith2fa,
} from "./helpers";

/**
 * NFR-1.3, FR-1.3: a student can open only their own records and their own
 * batch's classes, materials and notices. Another student's ids behave like
 * missing ones; admin pages are out of reach.
 */

test.beforeEach(resetSignInRateLimits);

async function twoStudents() {
  const courseA = await createTestCourse();
  const courseB = await createTestCourse();
  const a = await createTestEnrolment(courseA.batchId, "LKR", "90000");
  const b = await createTestEnrolment(courseB.batchId, "LKR", "90000");
  const classA = await addTestClass(courseA.batchId, {
    number: 1,
    topic: "Topic of A",
    startsAt: null,
  });
  const classB = await addTestClass(courseB.batchId, {
    number: 1,
    topic: "Topic of B",
    startsAt: null,
  });
  const fileA = await addTestFile("class_material", classA, "a-slides.pdf");
  const fileB = await addTestFile("class_material", classB, "b-slides.pdf");
  const paymentB = await createPendingUpload(b.enrolmentId, "1000", "LKR", "1");
  const receiptB = await addTestFile("payment_receipt", paymentB, "b-receipt.pdf");
  await addTestNotice(courseA.courseId, courseA.batchId, "Notice for A");
  await addTestNotice(courseB.courseId, courseB.batchId, "Notice for B");
  return { courseA, courseB, a, b, fileA, fileB, paymentB, receiptB };
}

test("a student cannot open another student's records (NFR-1.3)", async ({ page }) => {
  test.setTimeout(180_000);
  const t = await twoStudents();
  const password = await setTestPassword(t.a.userId);
  try {
    await signInStudent(page, t.a.email, password);
    const get = (url: string) => page.request.get(url, { maxRedirects: 0 });

    // Files: own class material opens; the other batch's and the other student's receipt do not.
    expect([302, 303, 307]).toContain((await get(`/api/files/${t.fileA}`)).status());
    expect((await get(`/api/files/${t.fileB}`)).status()).toBe(404);
    expect((await get(`/api/files/${t.receiptB}`)).status()).toBe(404);

    // Uploads onto someone else's records are refused.
    for (const body of [
      { ownerType: "payment_receipt", ownerId: t.paymentB, name: "x.pdf", size: 100 },
      { ownerType: "class_material", ownerId: t.fileB, name: "x.pdf", size: 100 },
    ]) {
      const r = await page.request.post("/api/uploads/presign", { data: body });
      expect(r.status()).toBe(422);
    }

    // Pay & upload for B's enrolment is a 404 page.
    const upload = await page.goto(`/portal/payments/upload?enrolment=${t.b.enrolmentId}`);
    expect(upload?.status()).toBe(404);

    // Only A's classes and notices show.
    await gotoStable(page, "/portal/classes");
    await expect(page.getByText("Topic of A")).toBeVisible();
    await expect(page.getByText("Topic of B")).toHaveCount(0);
    await gotoStable(page, "/portal/notices");
    await expect(page.getByText("Notice for A")).toBeVisible();
    await expect(page.getByText("Notice for B")).toHaveCount(0);

    // Admin pages, including the admin's preview of B, send the student back to the portal.
    for (const url of [
      "/admin",
      `/admin/students/${t.b.studentId}/portal`,
      `/admin/students/${t.b.studentId}`,
    ]) {
      await page.goto(url);
      await expect(page).toHaveURL(/\/portal$/);
    }
  } finally {
    await archiveApplicant(t.a.email);
    await archiveApplicant(t.b.email);
    await archiveCourseByCode(t.courseA.code);
    await archiveCourseByCode(t.courseB.code);
  }
});

test("an admin views a student's portal read-only (FR-18.1)", async ({ page }) => {
  test.setTimeout(180_000);
  const t = await twoStudents();
  const admin = await createTestAdminWith2fa();
  try {
    await signInWith2fa(page, admin);
    await gotoStable(page, `/admin/students/${t.b.studentId}`);
    await page.getByRole("link", { name: "View as student" }).click();
    await expect(page.getByText(/Read-only preview of/)).toBeVisible();
    await expect(page.getByText("Notice for B")).toBeVisible();
    await page.getByRole("link", { name: "My payments" }).first().click();
    await expect(page).toHaveURL(/tab=payments/);
    await expect(page.getByText("Awaiting check")).toBeVisible();
    await expect(page.getByRole("link", { name: "Pay & upload" })).toHaveCount(0);
    await gotoStable(page, `/admin/students/${t.b.studentId}/portal?tab=profile`);
    await expect(page.getByRole("button", { name: "Save details" })).toHaveCount(0);
    await expect(page.getByRole("button", { name: "Change password" })).toHaveCount(0);
  } finally {
    await archiveUser(admin.id);
    await archiveApplicant(t.a.email);
    await archiveApplicant(t.b.email);
    await archiveCourseByCode(t.courseA.code);
    await archiveCourseByCode(t.courseB.code);
  }
});
