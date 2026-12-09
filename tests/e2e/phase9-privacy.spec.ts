import { expect, test } from "@playwright/test";
import {
  addAuditMention,
  addTestPayment,
  archiveCourseByCode,
  archiveUser,
  auditMentions,
  createTestAdminWith2fa,
  createTestCourse,
  createTestEnrolment,
  erasureState,
  gotoStable,
  notificationTypes,
  resetSignInRateLimits,
  setStudentIdNumber,
  setTestPassword,
  signInStudent,
  signInWith2fa,
  tryEditAuditLog,
} from "./helpers";

/**
 * Phase 9 data protection (NFR-1.7): the ID number never reaches the student's
 * browser; a student downloads their data and asks for deletion; ACL exports
 * and erases it, keeping the money records.
 */

test.beforeEach(resetSignInRateLimits);

test("students never see ID numbers; export, request and erase (NFR-1.7)", async ({
  page,
  browser,
}) => {
  test.setTimeout(180_000);
  const admin = await createTestAdminWith2fa();
  const course = await createTestCourse();
  const idNumber = `E2E${Date.now()}V`;
  try {
    const st = await createTestEnrolment(course.batchId, "LKR", "90000");
    await setStudentIdNumber(st.studentId, idNumber);
    await addTestPayment(st.enrolmentId, {
      amount: "45000.00",
      currency: "LKR",
      rate: "1",
      amountLkr: "45000.00",
      paidOn: "2026-01-10",
      confirmedBy: admin.id,
    });
    const password = await setTestPassword(st.userId);
    // What a failed sign-in and an unrelated admin edit leave in the audit log.
    await addAuditMention(st.userId, { email: st.email });
    await addAuditMention(crypto.randomUUID(), { note: `ID ${idNumber} checked` });

    // Student: no portal page or payload carries the ID number.
    const sctx = await browser.newContext();
    const sp = await sctx.newPage();
    await signInStudent(sp, st.email, password);
    for (const path of ["/portal", "/portal/profile", "/portal/payments", "/portal/classes"]) {
      await gotoStable(sp, path);
      expect(await sp.content(), path).not.toContain(idNumber);
    }
    // Own data download includes their details.
    const mine = await sp.request.get("/api/me/data");
    expect(mine.status()).toBe(200);
    const json = await mine.json();
    expect(json.profile.email).toBe(st.email);
    expect(json.enrolments[0].payments).toHaveLength(1);
    // Ask for deletion: admins are notified.
    await gotoStable(sp, "/portal/profile");
    await sp.getByRole("button", { name: "Ask ACL to delete my data" }).click();
    await sp.getByRole("button", { name: "Send request" }).click();
    await expect(sp.getByRole("button", { name: "Deletion requested" })).toBeDisabled();
    await expect
      .poll(async () => (await notificationTypes(admin.id)).map((n) => n.type))
      .toContain("erasure_request");

    // Admin: export, then erase.
    await signInWith2fa(page, admin);
    const exp = await page.request.get(`/api/exports/student/${st.studentId}`);
    expect(exp.status()).toBe(200);
    expect((await exp.json()).profile.idNumber).toBe(idNumber);
    // A student cannot use the admin export.
    expect((await sp.request.get(`/api/exports/student/${st.studentId}`)).status()).toBe(403);

    expect(await auditMentions(st.email)).toBeGreaterThan(0);
    expect(await auditMentions(idNumber)).toBeGreaterThan(0);
    await gotoStable(page, `/admin/students/${st.studentId}`);
    await page.getByRole("button", { name: "Erase personal data" }).click();
    const dialog = page.getByRole("dialog");
    const confirm = dialog.getByRole("button", { name: "Erase data" });
    await expect(confirm).toBeDisabled();
    await dialog.getByLabel(/to confirm/).fill("erase");
    await confirm.click();
    await page.waitForURL(/\/admin\/students$/);

    const after = await erasureState(st.studentId);
    expect(after).toMatchObject({
      erased: true,
      id_number: null,
      whatsapp: "",
      active: false,
      no_password: true,
      enrolments: 1,
      payments: 1,
    });
    expect(after.full_name).toMatch(/^Erased student /);
    expect(after.email).toMatch(/@erased\.invalid$/);
    expect(await auditMentions(st.email)).toBe(0);
    expect(await auditMentions(idNumber)).toBe(0);
    // Outside an erasure the audit log stays append-only.
    expect(await tryEditAuditLog()).toContain("append-only");

    // The erased student is signed out and cannot sign in again.
    const res = await sp.request.get("/api/me/data");
    expect(res.status()).toBe(401);
    await sctx.close();
  } finally {
    await archiveCourseByCode(course.code);
    await archiveUser(admin.id);
  }
});
