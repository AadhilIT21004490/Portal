import { NextResponse } from "next/server";
import { crossSiteOrigin } from "@/server/http/origin";
import { z } from "zod";
import { clientIp } from "@/server/auth/client-ip";
import { finishApplicantUpload, UploadRejected } from "@/server/services/files";

/** Applicant upload step 2: confirm the object arrived. */
export async function POST(req: Request) {
  if (crossSiteOrigin(req.headers))
    return NextResponse.json({ error: "Cross-site request refused" }, { status: 403 });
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
