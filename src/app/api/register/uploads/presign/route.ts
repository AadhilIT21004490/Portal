import { NextResponse } from "next/server";
import { crossSiteOrigin } from "@/server/http/origin";
import { clientIp } from "@/server/auth/client-ip";
import { publicPresignSchema, startApplicantUpload, UploadRejected } from "@/server/services/files";
import { StorageNotConfigured } from "@/server/storage/s3";

/** Applicant upload step 1 (no sign-in, FR-16.1): checks and a presigned PUT URL. */
export async function POST(req: Request) {
  if (crossSiteOrigin(req.headers))
    return NextResponse.json({ error: "Cross-site request refused" }, { status: 403 });
  const parsed = publicPresignSchema.safeParse(await req.json().catch(() => null));
  if (!parsed.success)
    return NextResponse.json({ error: "Invalid upload request" }, { status: 400 });
  try {
    return NextResponse.json(await startApplicantUpload(parsed.data, await clientIp()));
  } catch (e) {
    if (e instanceof UploadRejected)
      return NextResponse.json({ error: e.message }, { status: 422 });
    if (e instanceof StorageNotConfigured)
      return NextResponse.json({ error: e.message }, { status: 503 });
    throw e;
  }
}
