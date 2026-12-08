import { NextResponse } from "next/server";
import { prisma } from "@/server/db";
import { getPolicyDocumentId } from "@/server/services/settings";
import { presignGet } from "@/server/storage/s3";

/**
 * The terms and refund policy linked from the registration forms (FR-16.7, O-4).
 * Public: applicants have no account. Redirects to a 5-minute signed URL.
 */
export async function GET() {
  const id = await getPolicyDocumentId();
  const file = id
    ? await prisma.file.findFirst({
        where: { id, ownerType: "policy_document", status: "ready", archivedAt: null },
      })
    : null;
  if (!file?.storageKey) return NextResponse.json({ error: "Not available" }, { status: 404 });
  return NextResponse.redirect(await presignGet(file.storageKey, file.name, true));
}
