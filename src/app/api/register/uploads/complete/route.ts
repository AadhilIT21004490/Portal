import { NextResponse } from "next/server";
import { z } from "zod";
import { clientIp } from "@/server/auth/client-ip";
import { finishApplicantUpload, UploadRejected } from "@/server/services/files";

/** Applicant upload step 2: confirm the object arrived. */
export async function POST(req: Request) {
  const parsed = z
    .object({ fileId: z.uuid(), draftKey: z.uuid() })
    .safeParse(await req.json().catch(() => null));
  if (!parsed.success) return NextResponse.json({ error: "Invalid request" }, { status: 400 });
  try {
    return NextResponse.json(
      await finishApplicantUpload(parsed.data.fileId, parsed.data.draftKey, await clientIp()),
    );
  } catch (e) {
    if (e instanceof UploadRejected)
      return NextResponse.json({ error: e.message }, { status: 422 });
    throw e;
  }
}
