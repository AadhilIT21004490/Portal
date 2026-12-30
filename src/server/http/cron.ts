import "server-only";
import { timingSafeEqual } from "node:crypto";
import { env } from "@/server/env";

/**
 * Scheduled jobs have no session: "Authorization: Bearer <CRON_SECRET>" is the
 * access check (NFR-1.3). Always false while CRON_SECRET is not set.
 */
export function isCronRequest(req: Request): boolean {
  const secret = env().CRON_SECRET;
  const header = req.headers.get("authorization");
  if (!secret || !header) return false;
  const expected = Buffer.from(`Bearer ${secret}`);
  const given = Buffer.from(header);
  return expected.length === given.length && timingSafeEqual(expected, given);
}
