import { NextResponse } from "next/server";
import { apiGuard } from "@/server/auth/guards";
import { writeAudit } from "@/server/db";
import { TABLE_EXPORTS, tableExportName } from "@/server/table-exports";
import { toXlsx, XLSX_TYPE } from "@/server/xlsx";

/**
 * FR-4.6: any admin table as an Excel file, with the page's filters
 * (`/api/exports/table/<name>?<filters>`). Admins only (NFR-1.3); each export is audited.
 */
export async function GET(req: Request, { params }: { params: Promise<{ table: string }> }) {
  const ctx = await apiGuard("admin");
  if (ctx instanceof NextResponse) return ctx;
  const name = tableExportName.safeParse((await params).table);
  if (!name.success) return NextResponse.json({ error: "Not found" }, { status: 404 });
  const sp = new URL(req.url).searchParams;
  const result = await TABLE_EXPORTS[name.data](sp);
  if (!result) return NextResponse.json({ error: "Not found" }, { status: 404 });

  await writeAudit(
    { userId: ctx.user.id, ip: ctx.ip },
    {
      action: "export",
      entity: result.entity,
      entityId: result.entityId ?? null,
      after: {
        format: "xlsx",
        table: name.data,
        filters: Object.fromEntries(sp),
        rows: result.sheets.reduce((n, s) => n + s.rows.length, 0),
      },
    },
  );

  return new NextResponse(await toXlsx(result.sheets), {
    headers: {
      "Content-Type": XLSX_TYPE,
      "Content-Disposition": `attachment; filename="${result.file}.xlsx"`,
      "Cache-Control": "no-store",
    },
  });
}
