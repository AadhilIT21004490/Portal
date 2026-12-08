import { NextResponse } from "next/server";
import ExcelJS from "exceljs";
import { z } from "zod";
import { apiGuard } from "@/server/auth/guards";
import { prisma, writeAudit } from "@/server/db";
import { fileSlug, safeText, toCsv, type Cell } from "@/server/exports";
import { paymentSlots } from "@/server/payments-math";
import { batchStudents } from "@/server/services/students";

/** FR-4.6: a batch or session list as Excel or CSV. Admins only (NFR-1.3); each export is audited. */
export async function GET(req: Request, { params }: { params: Promise<{ batchId: string }> }) {
  const ctx = await apiGuard("admin");
  if (ctx instanceof NextResponse) return ctx;
  const { batchId } = await params;
  if (!z.uuid().safeParse(batchId).success)
    return NextResponse.json({ error: "Not found" }, { status: 404 });
  const batch = await prisma.batch.findFirst({
    where: { id: batchId, archivedAt: null, course: { archivedAt: null } },
    include: { course: true },
  });
  if (!batch) return NextResponse.json({ error: "Not found" }, { status: 404 });
  const format = new URL(req.url).searchParams.get("format") === "csv" ? "csv" : "xlsx";
  const mock = batch.course.type === "mock_interview";
  const cur = batch.course.currency;
  const { rows, totals } = await batchStudents(batch.id);

  const header = [
    "Name",
    "City",
    "Country",
    "Working / studying",
    "Email",
    "WhatsApp",
    `Total fee (${cur})`,
    `Paid (${cur})`,
    `Balance (${cur})`,
    ...(mock
      ? ["Package"]
      : [
          "1st payment",
          "1st status",
          "2nd payment",
          "2nd status",
          "Final payment",
          "Final status",
        ]),
    "Active",
  ];
  const moneyCols = new Set([7, 8, 9]);
  if (!mock) [10, 12, 14].forEach((c) => moneyCols.add(c));

  // Amounts go out as the exact 2-decimal strings; the xlsx writer turns them
  // into numeric cells so ACL can sum them in Excel.
  const body: Cell[][] = rows.map((r) => {
    const slots = paymentSlots(r.instalments);
    return [
      r.name,
      r.city,
      r.country,
      r.workStatus,
      r.email,
      r.whatsapp,
      r.net,
      r.paid,
      r.balance,
      ...(mock
        ? [r.mockPackage ? `${r.mockPackage} mock${r.mockPackage === 1 ? "" : "s"}` : ""]
        : slots.flatMap((i) => (i ? [i.amount, i.status] : ["", ""]))),
      r.active ? "Yes" : "No",
    ];
  });
  const totalRow: Cell[] = [
    "Totals",
    "",
    "",
    "",
    "",
    "",
    totals.net,
    totals.paid,
    totals.balance,
    ...(mock ? [""] : totals.bySlot.flatMap((t) => [t, "paid"])),
    "",
  ];

  await writeAudit(
    { userId: ctx.user.id, ip: ctx.ip },
    {
      action: "export",
      entity: "Batch",
      entityId: batch.id,
      after: { format, rows: rows.length },
    },
  );

  const name = `${fileSlug(batch.course.code)}-${fileSlug(batch.code)}-${mock ? "candidates" : "students"}`;
  if (format === "csv") {
    return new NextResponse(toCsv(header, [...body, totalRow]), {
      headers: {
        "Content-Type": "text/csv; charset=utf-8",
        "Content-Disposition": `attachment; filename="${name}.csv"`,
        "Cache-Control": "no-store",
      },
    });
  }

  const wb = new ExcelJS.Workbook();
  wb.creator = "ACL Academy Portal";
  const ws = wb.addWorksheet(fileSlug(batch.code).slice(0, 31));
  ws.addRow(header).font = { bold: true };
  for (const r of [...body, totalRow]) {
    ws.addRow(
      r.map((v, idx) =>
        moneyCols.has(idx + 1) && typeof v === "string" && /^-?\d+(\.\d+)?$/.test(v)
          ? Number(v)
          : typeof v === "string"
            ? safeText(v)
            : v,
      ),
    );
  }
  ws.lastRow!.font = { bold: true };
  moneyCols.forEach((c) => (ws.getColumn(c).numFmt = "#,##0.00"));
  ws.columns.forEach((col) => (col.width = 16));
  ws.getColumn(1).width = 28;
  ws.getColumn(5).width = 30;
  ws.views = [{ state: "frozen", ySplit: 1 }];
  const buf = await wb.xlsx.writeBuffer();
  return new NextResponse(new Uint8Array(buf as ArrayBuffer), {
    headers: {
      "Content-Type": "application/vnd.openxmlformats-officedocument.spreadsheetml.sheet",
      "Content-Disposition": `attachment; filename="${name}.xlsx"`,
      "Cache-Control": "no-store",
    },
  });
}
