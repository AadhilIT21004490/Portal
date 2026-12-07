import "server-only";
import { prisma } from "@/server/db";

/**
 * Fixed-window rate limit stored in Postgres (NFR-1.6). One atomic upsert per
 * hit, so concurrent requests cannot both slip under the limit.
 * Returns true when the request is allowed.
 */
export async function hitRateLimit(
  key: string,
  limit: number,
  windowSeconds: number,
): Promise<boolean> {
  const rows = await prisma.$queryRaw<{ count: number }[]>`
    INSERT INTO rate_limits (key, window_start, count)
    VALUES (${key}, now(), 1)
    ON CONFLICT (key) DO UPDATE SET
      count = CASE WHEN rate_limits.window_start <= now() - ${windowSeconds}::int * interval '1 second'
                   THEN 1 ELSE rate_limits.count + 1 END,
      window_start = CASE WHEN rate_limits.window_start <= now() - ${windowSeconds}::int * interval '1 second'
                   THEN now() ELSE rate_limits.window_start END
    RETURNING count`;
  return (rows[0]?.count ?? 0) <= limit;
}
