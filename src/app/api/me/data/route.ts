import { NextResponse } from "next/server";
import { apiGuard } from "@/server/auth/guards";
import { writeAudit } from "@/server/db";
import { hitRateLimit } from "@/server/rate-limit";
import { studentIdForUser } from "@/server/services/portal";
import { personalDataExport } from "@/server/services/privacy";

/** NFR-1.7: a student downloads their own data as JSON. Rate limited; audited. */
export async function GET() {
  const ctx = await apiGuard("student");
  if (ctx instanceof NextResponse) return ctx;
  if (!(await hitRateLimit(`mydata:${ctx.user.id}`, 5, 60 * 60)))
    return NextResponse.json({ error: "Try again in an hour" }, { status: 429 });
  const studentId = await studentIdForUser(ctx.user.id);
  const data = studentId && (await personalDataExport(studentId, { forStudent: true }));
  if (!data) return NextResponse.json({ error: "Not found" }, { status: 404 });
  await writeAudit(
    { userId: ctx.user.id, ip: ctx.ip },
    { action: "personal_data_export", entity: "Student", entityId: studentId },
  );
  return new NextResponse(JSON.stringify(data, null, 2), {
    headers: {
      "Content-Type": "application/json; charset=utf-8",
      "Content-Disposition": 'attachment; filename="my-acl-data.json"',
      "Cache-Control": "no-store",
    },
  });
}
