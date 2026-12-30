import { NextResponse } from "next/server";
import { writeAudit } from "@/server/db";
import { isCronRequest } from "@/server/http/cron";
import { runPaymentReminders } from "@/server/services/payments";

/**
 * Nightly balance reminders (FR-17.2): due within 3 days, and overdue.
 * Vercel Cron calls this with "Authorization: Bearer <CRON_SECRET>" (vercel.json).
 * No session here, so the secret is the access check (NFR-1.3).
 */
export const dynamic = "force-dynamic";

export async function GET(req: Request) {
  if (!isCronRequest(req)) return NextResponse.json({ error: "Unauthorised" }, { status: 401 });
  const result = await runPaymentReminders();
  await writeAudit(
    { userId: null, ip: null },
    { action: "cron_reminders", entity: "Instalment", after: result },
  );
  return NextResponse.json(result);
}
