import { expect, test } from "@playwright/test";
import ExcelJS from "exceljs";
import {
  addTestPayment,
  addTestRefund,
  archiveCourseByCode,
  archiveExpensesIn,
  archiveUser,
  createTestAdminWith2fa,
  createTestCourse,
  createTestEnrolment,
  expensesIn,
  getTaxSetting,
  gotoStable,
  resetSignInRateLimits,
  setTaxSetting,
  signInWith2fa,
  tryChangeExpenseRate,
} from "./helpers";

/**
 * Phase 8 exit check (docs/SPEC.md B6): finance totals for a test month match
 * a hand-made spreadsheet. The test month is March of a random past year, so
 * no other data falls in it. The hand-made figures (LKR, tax 30%):
 *
 *   Received  Course A 90,000.00 (LKR) + Course B 750 SAR @ 80.25 = 60,187.50
 *             (a pending 45,000 upload does not count)          = 150,187.50
 *   Refunds   Course A 10,000.00
 *   Income                                                       = 140,187.50
 *   Expenses  Facebook ads 25,000 (A) + software 120 USD @ 300.50 = 36,060 (General)
 *             + rent 50,000 (General)                            = 111,060.00
 *   Profit                                                       =  29,127.50
 *   Tax 30%                                                      =   8,738.25
 *   After tax                                                    =  20,389.25
 *
 *   By course: A 80,000 − 25,000 = 55,000; B 60,187.50; General −86,060.
 *   February adds 500 SAR @ 79.50 = 39,750 income, so the year's profit is
 *   68,877.50, tax 20,663.25, after tax 48,214.25.
 */

test.beforeEach(resetSignInRateLimits);

const PDF = Buffer.from("%PDF-1.4\n% e2e receipt\n%%EOF\n");

test("finance totals for a test month match the hand-made figures (FR-8.1 to FR-8.4, FR-2.3)", async ({
  page,
}) => {
  test.setTimeout(300_000);
  const year = 1995 + Math.floor(Math.random() * 20);
  const ymd = (m: number, d: number) =>
    `${year}-${String(m).padStart(2, "0")}-${String(d).padStart(2, "0")}`;
  const a = await createTestCourse();
  const b = await createTestCourse({ currency: "SAR", fee: "750" });
  const sa = await createTestEnrolment(a.batchId, "LKR", "90000");
  const sb = await createTestEnrolment(b.batchId, "SAR", "750");
  const admin = await createTestAdminWith2fa();
  const savedTax = await getTaxSetting();
  try {
    await setTaxSetting({ percent: "30" });
    await addTestPayment(sa.enrolmentId, {
      amount: "90000",
      currency: "LKR",
      rate: "1",
      amountLkr: "90000",
      paidOn: ymd(3, 5),
      confirmedBy: admin.id,
    });
    await addTestPayment(sa.enrolmentId, {
      amount: "45000",
      currency: "LKR",
      rate: "1",
      amountLkr: "45000",
      paidOn: ymd(3, 6),
      status: "pending",
      confirmedBy: admin.id,
    });
    await addTestPayment(sb.enrolmentId, {
      amount: "750",
      currency: "SAR",
      rate: "80.25",
      amountLkr: "60187.50",
      paidOn: ymd(3, 10),
      confirmedBy: admin.id,
    });
    await addTestPayment(sb.enrolmentId, {
      amount: "500",
      currency: "SAR",
      rate: "79.50",
      amountLkr: "39750",
      paidOn: ymd(2, 14),
      confirmedBy: admin.id,
    });
    await addTestRefund(sa.enrolmentId, admin.id, { amount: "10000", refundedOn: ymd(3, 20) });

    await signInWith2fa(page, admin);

    // 1. Three expenses through the form, one in USD, one with a receipt (FR-8.1).
    await gotoStable(page, "/admin/expenses");
    const add = async (e: {
      date: string;
      category: string;
      description: string;
      amount: string;
      currency?: string;
      rate?: string;
      course?: string;
    }) => {
      await page.getByRole("button", { name: "Add expense" }).click();
      const d = page.getByRole("dialog");
      await d.getByLabel("Date", { exact: true }).fill(e.date);
      await d.getByLabel("Category").selectOption(e.category);
      await d.getByLabel("Description").fill(e.description);
      if (e.course) await d.getByLabel("Course").selectOption({ label: e.course });
      await d.getByLabel("Amount").fill(e.amount);
      if (e.currency) {
        await d.getByLabel("Currency").selectOption(e.currency);
        await d.getByLabel(`1 ${e.currency} in LKR`).fill(e.rate!);
      }
      await d.getByRole("button", { name: "Save expense" }).click();
      await expect(page.getByRole("dialog", { name: "Receipts" })).toBeVisible();
    };
    await add({
      date: ymd(3, 2),
      category: "Facebook & Instagram ads",
      description: "E2E Facebook ads",
      amount: "25,000",
      course: `E2E Course ${a.code} (${a.code})`,
    });
    await page
      .getByRole("dialog", { name: "Receipts" })
      .locator('input[type="file"]')
      .setInputFiles({
        name: "fb-invoice.pdf",
        mimeType: "application/pdf",
        buffer: PDF,
      });
    await expect(page.getByText("Receipt attached")).toBeVisible();
    await page.getByRole("button", { name: "Done" }).click();
    await add({
      date: ymd(3, 15),
      category: "Software & subscriptions",
      description: "E2E software",
      amount: "120",
      currency: "USD",
      rate: "300.50",
    });
    await page.getByRole("button", { name: "Done" }).click();
    await add({ date: ymd(3, 28), category: "Rent", description: "E2E rent", amount: "50000" });
    await page.getByRole("button", { name: "Done" }).click();

    const saved = await expensesIn(year, 3);
    expect(saved.map((e) => e.amount_lkr).sort()).toEqual(["25000.00", "36060.00", "50000.00"]);
    // The rate is locked once saved (NFR-5.2).
    expect(
      await tryChangeExpenseRate(saved.find((e) => e.description === "E2E software")!.id, "1"),
    ).toMatch(/locked/);

    await gotoStable(page, `/admin/expenses?year=${year}&month=3`);
    await expect(page.getByText("111,060.00").first()).toBeVisible();

    // 2. Finance for March matches the hand-made figures (FR-8.2, FR-8.3).
    await gotoStable(page, `/admin/finance?year=${year}&month=3`);
    const totals = page.getByRole("region", { name: `Totals, Mar ${year}` });
    for (const [label, value] of [
      ["Income", "140,187.50"],
      ["Expenses", "111,060.00"],
      ["Profit before tax", "29,127.50"],
      ["Estimated tax (30%)", "8,738.25"],
      ["Profit after tax", "20,389.25"],
    ])
      await expect(totals).toContainText(`${label}${value}`);
    await expect(totals).toContainText("150,187.50 received − 10,000.00 refunded");

    const cat = page.getByRole("table", { name: `Expenses by category, Mar ${year}` });
    await expect(cat).toContainText("Facebook & Instagram ads25,000.00");
    await expect(cat).toContainText("Software & subscriptions36,060.00");
    await expect(cat).toContainText("Rent50,000.00");
    const byCourse = page.getByRole("table", { name: `Profit by course, Mar ${year}` });
    await expect(byCourse.getByRole("row", { name: new RegExp(a.code) })).toContainText(
      "55,000.00",
    );
    await expect(byCourse.getByRole("row", { name: new RegExp(b.code) })).toContainText(
      "60,187.50",
    );
    await expect(byCourse.getByRole("row", { name: /General/ })).toContainText("-86,060.00");

    // The whole year adds February (by month, and the year's tax on the year's profit).
    await gotoStable(page, `/admin/finance?year=${year}`);
    const months = page.getByRole("table", { name: `By month, ${year}` });
    await expect(months.getByRole("row", { name: /^Feb/ })).toContainText("39,750.00");
    await expect(months.getByRole("row", { name: /^Feb/ })).toContainText("11,925.00");
    const yearTotals = page.getByRole("region", { name: `Totals, ${year}` });
    await expect(yearTotals).toContainText("Profit before tax68,877.50");
    await expect(yearTotals).toContainText("Estimated tax (30%)20,663.25");
    await expect(yearTotals).toContainText("Profit after tax48,214.25");

    // 3. Excel and PDF exports carry the same figures (FR-8.4, NFR-7.2).
    const xlsx = await page.request.get(`/api/exports/finance?year=${year}&month=3&format=xlsx`);
    expect(xlsx.status()).toBe(200);
    const wb = new ExcelJS.Workbook();
    await wb.xlsx.load((await xlsx.body()) as unknown as ArrayBuffer);
    const summary = wb.worksheets[0]!;
    const value = (label: string) => {
      let v: unknown;
      summary.eachRow((r) => {
        if (String(r.getCell(1).value).startsWith(label)) v = r.getCell(2).value;
      });
      return v;
    };
    expect(value("Income")).toBe(140187.5);
    expect(value("Expenses")).toBe(111060);
    expect(value("Profit before tax")).toBe(29127.5);
    expect(value("Estimated tax")).toBe(8738.25);
    expect(value("Profit after tax")).toBe(20389.25);
    expect(wb.getWorksheet("Expenses")!.rowCount).toBe(4);
    const pdf = await page.request.get(`/api/exports/finance?year=${year}&month=3&format=pdf`);
    expect(pdf.status()).toBe(200);
    expect(pdf.headers()["content-type"]).toBe("application/pdf");
    expect((await pdf.body()).subarray(0, 5).toString()).toBe("%PDF-");
  } finally {
    await setTaxSetting(savedTax && !savedTax.archived_at ? savedTax.value : null);
    await archiveExpensesIn(year);
    await archiveCourseByCode(a.code);
    await archiveCourseByCode(b.code);
    await archiveUser(admin.id);
    await archiveUser(sa.userId);
    await archiveUser(sb.userId);
  }
});

test("the dashboard shows this year's finance summary (FR-2.3)", async ({ page }) => {
  const admin = await createTestAdminWith2fa();
  try {
    await signInWith2fa(page, admin);
    await gotoStable(page, "/admin");
    const box = page.getByRole("region", { name: `Finance ${new Date().getFullYear()}` });
    for (const label of [
      "Income",
      "Expenses",
      "Profit before tax",
      "Estimated tax",
      "Profit after tax",
    ])
      await expect(box).toContainText(label);
  } finally {
    await archiveUser(admin.id);
  }
});
