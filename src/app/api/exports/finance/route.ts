import { NextResponse } from "next/server";
import ExcelJS from "exceljs";
import { apiGuard } from "@/server/auth/guards";
import { writeAudit } from "@/server/db";
import { safeText } from "@/server/exports";
import { MONTHS, formatDay } from "@/lib/dates";
import { financePdf, periodLabel } from "@/server/finance-pdf";
import { financeReport, financeYears, listExpenses } from "@/server/services/finance";

/**
 * FR-8.4, NFR-7.2: the finance report as Excel (.xlsx) or PDF, for a year or
 * one month. Admins only (NFR-1.3); each export is audited.
 */
export async function GET(req: Request) {
  const ctx = await apiGuard("admin");
  if (ctx instanceof NextResponse) return ctx;
  const sp = new URL(req.url).searchParams;
  const years = await financeYears();
  const year = Number(sp.get("year"));
  if (!years.includes(year)) return NextResponse.json({ error: "Not found" }, { status: 404 });
  const m = Number(sp.get("month"));
  const month = m >= 1 && m <= 12 ? m : undefined;
  const format = sp.get("format") === "pdf" ? "pdf" : "xlsx";
  const report = await financeReport(year, month);

  await writeAudit(
    { userId: ctx.user.id, ip: ctx.ip },
    { action: "export", entity: "Finance", entityId: null, after: { format, year, month } },
  );
  const name = `acl-finance-${year}${month ? `-${String(month).padStart(2, "0")}` : ""}`;

  if (format === "pdf") {
    const pdf = await financePdf(report);
    return new NextResponse(new Uint8Array(pdf), {
      headers: {
        "Content-Type": "application/pdf",
        "Content-Disposition": `attachment; filename="${name}.pdf"`,
        "Cache-Control": "no-store",
      },
    });
  }

  // Amounts go out as numbers (from exact 2-decimal strings) so ACL can sum them.
  const n = (v: string | null) => (v === null ? "Not set" : Number(v));
  const wb = new ExcelJS.Workbook();
  wb.creator = "ACL Academy Portal";
  const sheet = (title: string, header: string[], rows: (string | number | null)[][]) => {
    const ws = wb.addWorksheet(title);
    ws.addRow(header).font = { bold: true };
    for (const r of rows) ws.addRow(r.map((v) => (typeof v === "string" ? safeText(v) : v)));
    ws.columns.forEach((c, i) => {
      c.width = i === 0 ? 34 : 16;
      if (i > 0) c.numFmt = "#,##0.00";
    });
    ws.views = [{ state: "frozen", ySplit: 1 }];
    return ws;
  };
  const t = report.totals;
  sheet(
    `Summary ${periodLabel(report)}`.slice(0, 31),
    ["Figure", "LKR"],
    [
      ["Payments received (confirmed)", n(t.received)],
      ["Refunds", n(t.refunded)],
      ["Income", n(t.income)],
      ["Expenses", n(t.expenses)],
      ["Profit before tax", n(t.profit)],
      [
        `Estimated tax (${report.taxPercent ?? "rate not set"}${report.taxPercent ? "%" : ""})`,
        n(t.tax),
      ],
      ["Profit after tax", n(t.afterTax)],
    ],
  );
  sheet(
    `By month ${year}`,
    ["Month", "Received", "Refunds", "Income", "Expenses", "Profit", "Tax", "After tax"],
    report.months.map((r) => [
      MONTHS[r.month - 1]!,
      n(r.received),
      n(r.refunded),
      n(r.income),
      n(r.expenses),
      n(r.profit),
      n(r.tax),
      n(r.afterTax),
    ]),
  );
  sheet(
    "By category",
    ["Category", "Expenses (LKR)"],
    report.byCategory.map((c) => [c.category, n(c.amount)]),
  );
  sheet(
    "By course",
    ["Course", "Income", "Expenses", "Profit"],
    report.byCourse.map((c) => [
      c.code ? `${c.name} (${c.code})` : c.name,
      n(c.income),
      n(c.expenses),
      n(c.profit),
    ]),
  );
  // Every expense of the period (FR-8.1), not just one page.
  const expenses = [];
  for (let page = 1; ; page++) {
    const r = await listExpenses({ year, month, page, pageSize: 1000 });
    expenses.push(...r.rows);
    if (expenses.length >= r.total || !r.rows.length) break;
  }
  const ws = sheet(
    "Expenses",
    [
      "Description",
      "Date",
      "Category",
      "Course",
      "Amount",
      "Currency",
      "Rate to LKR",
      "LKR",
      "Method",
      "Note",
    ],
    expenses.map((e) => [
      e.description,
      formatDay(e.date),
      e.category,
      e.course ? e.course.code : "General",
      Number(e.amount.toString()),
      e.currency,
      Number(e.rateToLkr.toString()),
      Number(e.amountLkr.toString()),
      e.method ?? "",
      e.note ?? "",
    ]),
  );
  for (const c of [2, 3, 4, 6, 9, 10]) ws.getColumn(c).numFmt = "@";
  ws.getColumn(7).numFmt = "0.000000";

  const buf = await wb.xlsx.writeBuffer();
  return new NextResponse(new Uint8Array(buf as ArrayBuffer), {
    headers: {
      "Content-Type": "application/vnd.openxmlformats-officedocument.spreadsheetml.sheet",
      "Content-Disposition": `attachment; filename="${name}.xlsx"`,
      "Cache-Control": "no-store",
    },
  });
}
