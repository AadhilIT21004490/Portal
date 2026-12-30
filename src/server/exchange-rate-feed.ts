import { z } from "zod";
import { Prisma } from "@/generated/prisma/client";

/**
 * Reads ExchangeRate-API's open access feed (FR-14.3). Pure, so it is unit tested;
 * the request itself is in services/exchange-rates.ts.
 */

/** A bigger move than this, up or down, waits for an admin. */
export const MAX_RATE_MOVE_PERCENT = 5;

/** The feed refreshes daily; older data than this means it has stopped. */
const MAX_AGE_MS = 3 * 24 * 60 * 60_000;

const feedSchema = z.object({
  result: z.literal("success"),
  base_code: z.literal("USD"),
  time_last_update_unix: z.number().int().positive(),
  rates: z.record(z.string(), z.number().positive()),
});

/**
 * LKR per unit of each currency, as 6-decimal strings. The feed is per US dollar, so
 * 1 SAR = (LKR per USD) / (SAR per USD). Throws if anything is missing or stale: the
 * saved rates then stay as they are. The feed's numbers become Decimals before any
 * maths (NFR-5.1).
 */
export function ratesFromFeed(
  body: unknown,
  currencies: readonly string[],
  now: Date,
): Record<string, string> {
  const parsed = feedSchema.safeParse(body);
  if (!parsed.success) throw new Error("The rates service sent an answer we could not read");
  const { rates, time_last_update_unix } = parsed.data;
  if (now.getTime() - time_last_update_unix * 1000 > MAX_AGE_MS)
    throw new Error("The rates service has not updated its rates for more than 3 days");
  const perUsd = (code: string) => {
    const n = rates[code];
    if (n === undefined) throw new Error(`The rates service has no ${code} rate`);
    return new Prisma.Decimal(String(n));
  };
  const lkr = perUsd("LKR");
  return Object.fromEntries(
    currencies.map((c) => {
      const rate = lkr.div(perUsd(c)).toDecimalPlaces(6);
      if (rate.lte(0) || rate.gte(100_000_000)) throw new Error(`The ${c} rate is out of range`);
      return [c, rate.toFixed(6)];
    }),
  );
}

export type RateDecision = "unchanged" | "apply" | "hold";

/** What to do with a fetched rate, given the one in use (null if there is none yet). */
export function rateDecision(current: string | null, next: string): RateDecision {
  if (current === null) return "apply";
  const from = new Prisma.Decimal(current);
  const to = new Prisma.Decimal(next);
  if (to.eq(from)) return "unchanged";
  const limit = from.mul(MAX_RATE_MOVE_PERCENT).div(100);
  return to.minus(from).abs().gt(limit) ? "hold" : "apply";
}

/** "+6.2%" for the screen. */
export function rateMove(current: string, next: string): string {
  const from = new Prisma.Decimal(current);
  const move = new Prisma.Decimal(next).minus(from).mul(100).div(from);
  return `${move.gte(0) ? "+" : ""}${move.toFixed(1)}%`;
}
