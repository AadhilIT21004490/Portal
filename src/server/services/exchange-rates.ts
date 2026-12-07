import "server-only";
import { z } from "zod";
import { prisma, type Db } from "@/server/db";
import { PAYMENT_CURRENCIES } from "@/lib/currency";

/**
 * Default exchange rates to LKR (FR-14.1, O-2: entered by ACL for release 1).
 * These only pre-fill new payments; a payment copies and locks its own rate,
 * so changing a default never changes a saved payment (FR-7.3).
 */

export const FOREIGN_CURRENCIES = PAYMENT_CURRENCIES.filter((c) => c !== "LKR");

export const rateInputSchema = z.object({
  currency: z.enum(FOREIGN_CURRENCIES as unknown as [string, ...string[]]),
  rate: z
    .string()
    .trim()
    .regex(/^\d{1,8}(\.\d{1,6})?$/, "Enter a rate like 81.25 (up to 6 decimals)")
    .refine((v) => /[1-9]/.test(v), "Rate must be more than 0"),
  effectiveFrom: z.iso.date("Pick a date"),
});

export async function addExchangeRate(db: Db, input: z.infer<typeof rateInputSchema>) {
  const data = rateInputSchema.parse(input);
  return db.exchangeRate.create({
    data: {
      currency: data.currency,
      rateToLkr: data.rate,
      effectiveFrom: new Date(`${data.effectiveFrom}T00:00:00Z`),
    },
  });
}

export async function archiveExchangeRate(db: Db, id: string) {
  return db.exchangeRate.update({ where: { id }, data: { archivedAt: new Date() } });
}

/** Latest rate per currency that is already in effect. Rates come back as strings. */
export async function currentRates(on = new Date()) {
  const rows = await prisma.exchangeRate.findMany({
    where: { archivedAt: null, effectiveFrom: { lte: on } },
    orderBy: [{ currency: "asc" }, { effectiveFrom: "desc" }, { createdAt: "desc" }],
    distinct: ["currency"],
  });
  return FOREIGN_CURRENCIES.map((currency) => {
    const row = rows.find((r) => r.currency === currency);
    return {
      currency,
      rate: row ? row.rateToLkr.toFixed(6) : null,
      effectiveFrom: row?.effectiveFrom ?? null,
      id: row?.id,
    };
  });
}

export async function rateHistory(limit = 50) {
  const rows = await prisma.exchangeRate.findMany({
    where: { archivedAt: null },
    orderBy: [{ effectiveFrom: "desc" }, { createdAt: "desc" }],
    take: limit,
  });
  return rows.map((r) => ({ ...r, rate: r.rateToLkr.toFixed(6) }));
}
