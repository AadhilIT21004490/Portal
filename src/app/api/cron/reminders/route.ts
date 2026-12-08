import { timingSafeEqual } from "node:crypto";
import { NextResponse } from "next/server";
import { writeAudit } from "@/server/db";
import { env } from "@/server/env";
import { runPaymentReminders } from "@/server/services/payments";

/**
 * Nightly instalment reminders (FR-17.2): due within 3 days, and overdue.
 * Vercel Cron calls this with "Authorization: Bearer <CRON_SECRET>" (vercel.json).
 * No session here, so the secret is the access check (NFR-1.3).
 */
export const dynamic = "force-dynamic";

function authorised(header: string | null): boolean {
  const secret = env().CRON_SECRET;
  if (!secret || !header) return false;
  const expected = Buffer.from(`Bearer ${secret}`);
  const given = Buffer.from(header);
  return expected.length === given.length && timingSafeEqual(expected, given);
}

export async function GET(req: Request) {
  if (!authorised(req.headers.get("authorization")))
    return NextResponse.json({ error: "Unauthorised" }, { status: 401 });
  const result = await runPaymentReminders();
  await writeAudit(
    { userId: null, ip: null },
    { action: "cron_reminders", entity: "Instalment", after: result },
  );
  return NextResponse.json(result);
}
