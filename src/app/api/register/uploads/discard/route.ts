import { NextResponse } from "next/server";
import { z } from "zod";
import { discardApplicantUpload, UploadRejected } from "@/server/services/files";

/** The applicant removes one of their own not-yet-submitted files. */
export async function POST(req: Request) {
  const parsed = z
    .object({ fileId: z.uuid(), draftKey: z.uuid() })
    .safeParse(await req.json().catch(() => null));
  if (!parsed.success) return NextResponse.json({ error: "Invalid request" }, { status: 400 });
  try {
    await discardApplicantUpload(parsed.data.fileId, parsed.data.draftKey);
    return NextResponse.json({ ok: true });
  } catch (e) {
    if (e instanceof UploadRejected)
      return NextResponse.json({ error: e.message }, { status: 422 });
    throw e;
  }
}
