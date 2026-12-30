import { NextResponse } from "next/server";
import { writeAudit } from "@/server/db";
import { isCronRequest } from "@/server/http/cron";
import { runDailyRateUpdate } from "@/server/services/exchange-rates";

/**
 * Daily default exchange rates (FR-14.3), at 07:30 Sri Lanka time (vercel.json).
 * No session here, so CRON_SECRET is the access check (NFR-1.3).
 */
export const dynamic = "force-dynamic";

export async function GET(req: Request) {
  if (!isCronRequest(req)) return NextResponse.json({ error: "Unauthorised" }, { status: 401 });
  const result = await runDailyRateUpdate();
  await writeAudit(
    { userId: null, ip: null },
    { action: "cron_exchange_rates", entity: "ExchangeRate", after: result },
  );
  return NextResponse.json(result, { status: result.ok ? 200 : 502 });
}
