import { NextResponse } from "next/server";
import { z } from "zod";
import { apiGuard } from "@/server/auth/guards";
import { writeAudit } from "@/server/db";
import { personalDataExport } from "@/server/services/privacy";

/** NFR-1.7: everything ACL holds about one student, as JSON. Admins only; audited. */
export async function GET(_req: Request, { params }: { params: Promise<{ studentId: string }> }) {
  const ctx = await apiGuard("admin");
  if (ctx instanceof NextResponse) return ctx;
  const { studentId } = await params;
  if (!z.uuid().safeParse(studentId).success)
    return NextResponse.json({ error: "Not found" }, { status: 404 });
  const data = await personalDataExport(studentId, { forStudent: false });
  if (!data) return NextResponse.json({ error: "Not found" }, { status: 404 });
  await writeAudit(
    { userId: ctx.user.id, ip: ctx.ip },
    { action: "personal_data_export", entity: "Student", entityId: studentId },
  );
  return new NextResponse(JSON.stringify(data, null, 2), {
    headers: {
      "Content-Type": "application/json; charset=utf-8",
      "Content-Disposition": `attachment; filename="student-data-${studentId.slice(0, 8)}.json"`,
      "Cache-Control": "no-store",
    },
  });
}
