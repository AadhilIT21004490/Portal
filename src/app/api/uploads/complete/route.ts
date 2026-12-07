import { NextResponse } from "next/server";
import { z } from "zod";
import { apiGuard } from "@/server/auth/guards";
import { finishUpload, UploadRejected } from "@/server/services/files";

/** Step 2 of an upload: confirm the object arrived and mark the file ready. */
export async function POST(req: Request) {
  const ctx = await apiGuard("user");
  if (ctx instanceof NextResponse) return ctx;
  const parsed = z.object({ fileId: z.uuid() }).safeParse(await req.json().catch(() => null));
  if (!parsed.success) return NextResponse.json({ error: "Invalid request" }, { status: 400 });
  try {
    return NextResponse.json(await finishUpload(ctx, parsed.data.fileId));
  } catch (e) {
    if (e instanceof UploadRejected)
      return NextResponse.json({ error: e.message }, { status: 422 });
    throw e;
  }
}
