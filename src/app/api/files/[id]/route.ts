import { NextResponse } from "next/server";
import { z } from "zod";
import { apiGuard } from "@/server/auth/guards";
import { fileDownloadUrl } from "@/server/services/files";

/** Open or download a file: permission check, then redirect to a 5-minute signed URL (NFR-1.5). */
export async function GET(req: Request, { params }: { params: Promise<{ id: string }> }) {
  const ctx = await apiGuard("user");
  if (ctx instanceof NextResponse) return ctx;
  const { id } = await params;
  if (!z.uuid().safeParse(id).success)
    return NextResponse.json({ error: "Not found" }, { status: 404 });
  const download = new URL(req.url).searchParams.get("download") === "1";
  const url = await fileDownloadUrl(ctx, id, !download);
  if (!url) return NextResponse.json({ error: "Not found" }, { status: 404 });
  return NextResponse.redirect(url, { headers: { "Cache-Control": "no-store" } });
}
