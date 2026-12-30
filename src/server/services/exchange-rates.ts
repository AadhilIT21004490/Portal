import "server-only";
import { z } from "zod";
import { PAYMENT_CURRENCIES } from "@/lib/currency";
import { colomboInputs } from "@/lib/dates";
import { dbAs, prisma, type Db } from "@/server/db";
import { rateDecision, ratesFromFeed } from "@/server/exchange-rate-feed";
import { notifyAdmins } from "@/server/services/notifications";
import { getManualRateCurrencies, getRateSync, writeSetting } from "@/server/services/settings";

/**
 * Default exchange rates to LKR (FR-14.1), fetched daily or entered by ACL (FR-14.3, D-8).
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

/** Today's Sri Lanka calendar day as a DATE value. */
const todayDate = () => new Date(`${colomboInputs(new Date()).date}T00:00:00Z`);

const isHeld = { status: "held", archivedAt: null } as const;

async function archiveHeld(db: Db, currency: string) {
  if (await prisma.exchangeRate.count({ where: { currency, ...isHeld } }))
    await db.exchangeRate.updateMany({
      where: { currency, ...isHeld },
      data: { archivedAt: new Date() },
    });
}

/** Automatic or manual, per currency. Manual also drops a fetched rate still waiting. */
export async function setRateMode(db: Db, currency: string, automatic: boolean) {
  const manual = await getManualRateCurrencies();
  if (manual.includes(currency) === automatic)
    await writeSetting(db, "manual_rates", {
      currencies: automatic
        ? manual.filter((c) => c !== currency)
        : [...manual, currency].sort((a, b) => a.localeCompare(b)),
    });
  if (!automatic) await archiveHeld(db, currency);
}

/** A rate typed in by ACL. The currency turns manual, or the next update would replace it. */
export async function addExchangeRate(db: Db, input: z.infer<typeof rateInputSchema>) {
  const data = rateInputSchema.parse(input);
  await setRateMode(db, data.currency, false);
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
export async function currentRates() {
  const [rows, manual] = await Promise.all([
    prisma.exchangeRate.findMany({
      where: { archivedAt: null, status: "active", effectiveFrom: { lte: todayDate() } },
      orderBy: [{ currency: "asc" }, { effectiveFrom: "desc" }, { createdAt: "desc" }],
      distinct: ["currency"],
    }),
    getManualRateCurrencies(),
  ]);
  return FOREIGN_CURRENCIES.map((currency) => {
    const row = rows.find((r) => r.currency === currency);
    return {
      currency,
      rate: row ? row.rateToLkr.toFixed(6) : null,
      effectiveFrom: row?.effectiveFrom ?? null,
      id: row?.id,
      automatic: !manual.includes(currency),
    };
  });
}

export async function rateHistory(limit = 50) {
  const rows = await prisma.exchangeRate.findMany({
    where: { archivedAt: null, status: "active" },
    orderBy: [{ effectiveFrom: "desc" }, { createdAt: "desc" }],
    take: limit,
  });
  return rows.map((r) => ({ ...r, rate: r.rateToLkr.toFixed(6) }));
}

/** Fetched rates waiting for an admin, newest per currency. */
export async function heldRates() {
  const rows = await prisma.exchangeRate.findMany({
    where: isHeld,
    orderBy: [{ currency: "asc" }, { createdAt: "desc" }],
    distinct: ["currency"],
  });
  return rows.map((r) => ({ id: r.id, currency: r.currency, rate: r.rateToLkr.toFixed(6) }));
}

/** Accept a held rate, in use from today, or drop it. False if it is no longer waiting. */
export async function decideHeldRate(db: Db, id: string, accept: boolean): Promise<boolean> {
  const row = await prisma.exchangeRate.findFirst({ where: { id, ...isHeld } });
  if (!row) return false;
  await db.exchangeRate.update({
    where: { id },
    data: accept ? { status: "active", effectiveFrom: todayDate() } : { archivedAt: new Date() },
  });
  return true;
}

const FEED_URL = "https://open.er-api.com/v6/latest/USD";

async function fetchFeed(): Promise<unknown> {
  let res: Response;
  try {
    res = await fetch(FEED_URL, { cache: "no-store", signal: AbortSignal.timeout(10_000) });
  } catch {
    throw new Error("The rates service could not be reached");
  }
  if (res.status === 429) throw new Error("The rates service is busy. Try again in 20 minutes");
  if (!res.ok) throw new Error(`The rates service answered with error ${res.status}`);
  return res.json().catch(() => null);
}

export type RateUpdateResult =
  | { ok: true; updated: string[]; unchanged: string[]; held: string[] }
  | { ok: false; error: string };

/**
 * Fetch today's rates for the automatic currencies (FR-14.3). Big moves are held for an
 * admin. If the service fails, nothing changes and the last saved rates stay in use.
 */
export async function updateRatesFromFeed(db: Db): Promise<RateUpdateResult> {
  const result = {
    ok: true as const,
    updated: [] as string[],
    unchanged: [] as string[],
    held: [] as string[],
  };
  const current = (await currentRates()).filter((r) => r.automatic);
  if (current.length === 0) return result;

  let rates: Record<string, string>;
  try {
    rates = ratesFromFeed(
      await fetchFeed(),
      current.map((r) => r.currency),
      new Date(),
    );
  } catch (e) {
    const error = e instanceof Error ? e.message : "The rates service failed";
    const { lastSuccessAt } = await getRateSync();
    await writeSetting(db, "rate_sync", { lastSuccessAt, lastError: error });
    return { ok: false, error };
  }

  const waiting = await heldRates();
  const newlyHeld: string[] = [];
  for (const { currency, rate } of current) {
    const next = rates[currency]!;
    const decision = rateDecision(rate, next);
    const held = waiting.find((h) => h.currency === currency);
    if (decision === "hold") {
      result.held.push(currency);
      if (held?.rate === next) continue;
      if (!held) newlyHeld.push(currency);
    }
    if (held) await archiveHeld(db, currency);
    if (decision === "unchanged") {
      result.unchanged.push(currency);
      continue;
    }
    await db.exchangeRate.create({
      data: {
        currency,
        rateToLkr: next,
        effectiveFrom: todayDate(),
        source: "automatic",
        status: decision === "hold" ? "held" : "active",
      },
    });
    if (decision === "apply") result.updated.push(currency);
  }
  await writeSetting(db, "rate_sync", { lastSuccessAt: new Date().toISOString(), lastError: null });
  if (newlyHeld.length)
    await notifyAdmins({
      type: "rate_held",
      title: "Exchange rate needs checking",
      body: `Big change for ${newlyHeld.join(", ")}. The old rate stays in use until you accept the new one.`,
      link: "/admin/settings/exchange-rates",
    });
  return result;
}

/** The daily job: as above, and tells the admins if it failed. */
export async function runDailyRateUpdate(): Promise<RateUpdateResult> {
  const result = await updateRatesFromFeed(dbAs({ userId: null, ip: null }));
  if (!result.ok)
    await notifyAdmins({
      type: "rate_failed",
      title: "Exchange rates were not updated",
      body: `${result.error}. The last saved rates stay in use.`,
      link: "/admin/settings/exchange-rates",
    });
  return result;
}
