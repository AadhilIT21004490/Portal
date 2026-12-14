import { readFile } from "node:fs/promises";
import { expect, test } from "@playwright/test";
import ExcelJS from "exceljs";
import {
  addTestPayment,
  archiveCourseByCode,
  archiveUser,
  countAudit,
  createTestAdminWith2fa,
  createTestCourse,
  createTestEnrolment,
  gotoStable,
  resetSignInRateLimits,
  signInWith2fa,
} from "./helpers";

test.beforeEach(resetSignInRateLimits);

const XLSX = "spreadsheetml";

async function workbook(buf: Buffer) {
  const wb = new ExcelJS.Workbook();
  await wb.xlsx.load(buf as unknown as ArrayBuffer);
  return wb;
}

/** Column values of a sheet's rows, header first. */
function rowsOf(ws: ExcelJS.Worksheet) {
  const out: unknown[][] = [];
  ws.eachRow((r) => out.push((r.values as unknown[]).slice(1)));
  return out;
}

test("every admin table downloads as Excel with its filters (FR-4.6)", async ({
  page,
  playwright,
}) => {
  const admin = await createTestAdminWith2fa();
  const course = await createTestCourse();
  const today = new Date().toISOString().slice(0, 10);
  try {
    const student = await createTestEnrolment(course.batchId, "LKR", "90000");
    await addTestPayment(student.enrolmentId, {
      amount: "45000.00",
      currency: "LKR",
      rate: "1",
      amountLkr: "45000.00",
      paidOn: today,
      confirmedBy: admin.id,
    });
    await signInWith2fa(page, admin);

    // Batch payments: the Excel button downloads balances and payments, money as numbers.
    await gotoStable(page, `/admin/courses/${course.courseId}/${course.batchId}/payments`);
    const [download] = await Promise.all([
      page.waitForEvent("download"),
      page.getByRole("link", { name: "Excel" }).click(),
    ]);
    expect(download.suggestedFilename()).toMatch(/-payments\.xlsx$/);
    const wb = await workbook(await readFile((await download.path())!));
    const balances = rowsOf(wb.getWorksheet("Balances")!);
    expect(balances[0]).toEqual([
      "Name",
      "Fee (LKR)",
      "Paid (LKR)",
      "Balance (LKR)",
      "Due by",
      "Status",
    ]);
    expect(balances[1]!.slice(0, 4)).toEqual([student.name, 90000, 45000, 45000]);
    expect(rowsOf(wb.getWorksheet("Payments")!)[1]![0]).toBe(student.name);
    expect(await countAudit(course.batchId, "export")).toBeGreaterThanOrEqual(1);

    // The students list passes its search to the file, across all pages.
    await gotoStable(page, `/admin/students?q=${encodeURIComponent(student.name)}`);
    const href = await page.getByRole("link", { name: "Excel" }).getAttribute("href");
    expect(href).toContain("/api/exports/table/students?q=");
    const students = await page.request.get(href!);
    expect(students.headers()["content-type"]).toContain(XLSX);
    const studentRows = rowsOf((await workbook(await students.body())).worksheets[0]!);
    expect(studentRows.map((r) => r[0])).toEqual(["Name", student.name]);

    // Every other table answers with a workbook.
    for (const url of [
      "/api/exports/table/registrations?status=approved",
      "/api/exports/table/refunds?year=all",
      `/api/exports/table/payments?batch=${course.batchId}&year=${today.slice(0, 4)}`,
      "/api/exports/table/expenses",
      "/api/exports/table/admins",
      "/api/exports/table/exchange-rates",
      "/api/exports/table/audit?entity=User",
      `/api/exports/table/student-payments?student=${student.studentId}`,
    ]) {
      const res = await page.request.get(url);
      expect(res.status(), url).toBe(200);
      expect(res.headers()["content-type"], url).toContain(XLSX);
    }
    const all = await page.request.get(
      `/api/exports/table/payments?batch=${course.batchId}&year=${today.slice(0, 4)}`,
    );
    const paymentRows = rowsOf((await workbook(await all.body())).worksheets[0]!);
    expect(paymentRows[1]!.slice(0, 3)).toEqual([student.name, course.code, "B1"]);

    // Unknown tables and records are 404s; signed-out visitors get nothing.
    expect((await page.request.get("/api/exports/table/nope")).status()).toBe(404);
    expect(
      (await page.request.get("/api/exports/table/batch-payments?batch=not-a-uuid")).status(),
    ).toBe(404);
    const anon = await playwright.request.newContext({ baseURL: page.url() });
    const res = await anon.get("/api/exports/table/students", { maxRedirects: 0 });
    expect(res.status()).not.toBe(200);
    await anon.dispose();
  } finally {
    await archiveCourseByCode(course.code);
    await archiveUser(admin.id);
  }
});
