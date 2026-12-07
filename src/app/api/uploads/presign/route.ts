import { NextResponse } from "next/server";
import { apiGuard } from "@/server/auth/guards";
import { presignInputSchema, startUpload, UploadRejected } from "@/server/services/files";
import { StorageNotConfigured } from "@/server/storage/s3";

/** Step 1 of an upload: check the request and return a presigned PUT URL (NFR-1.5). */
export async function POST(req: Request) {
  const ctx = await apiGuard("user");
  if (ctx instanceof NextResponse) return ctx;
  const parsed = presignInputSchema.safeParse(await req.json().catch(() => null));
  if (!parsed.success)
    return NextResponse.json({ error: "Invalid upload request" }, { status: 400 });
  try {
    return NextResponse.json(await startUpload(ctx, parsed.data));
  } catch (e) {
    if (e instanceof UploadRejected)
      return NextResponse.json({ error: e.message }, { status: 422 });
    if (e instanceof StorageNotConfigured)
      return NextResponse.json({ error: e.message }, { status: 503 });
    throw e;
  }
}
