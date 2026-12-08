import { fromCents, toCents, type MoneyInput } from "@/lib/money";

/**
 * Payment maths (FR-7.1, FR-7.3, FR-7.4). Pure and unit tested (NFR-6.3).
 * All arithmetic is in whole cents (bigint); results are decimal strings.
 */

/** Default splits: full, 50/50, 40/30/30 (FR-7.1). */
export const PLAN_SPLITS: Record<number, number[]> = { 1: [100], 2: [50, 50], 3: [40, 30, 30] };

export const INSTALMENT_LABELS: Record<number, string[]> = {
  1: ["Full payment"],
  2: ["1st payment (advance)", "Final payment"],
  3: ["1st payment", "2nd payment", "Final payment"],
};

/** Fee after discount, never below zero. */
export function netFee(fee: MoneyInput, discount: MoneyInput = "0"): string {
  const net = toCents(fee) - toCents(discount);
  return fromCents(net < 0n ? 0n : net);
}

/**
 * Split a net fee into instalments by the plan's percentages. Each share is
 * rounded down to the cent; the last instalment takes the remainder, so the
 * amounts always add up exactly.
 */
export function splitInstalments(net: MoneyInput, plan: number) {
  const split = PLAN_SPLITS[plan];
  if (!split) throw new RangeError(`Unknown plan ${plan}`);
  const total = toCents(net);
  let given = 0n;
  return split.map((pct, i) => {
    const cents = i === split.length - 1 ? total - given : (total * BigInt(pct)) / 100n;
    given += cents;
    return { number: i + 1, label: INSTALMENT_LABELS[plan]![i]!, amount: fromCents(cents) };
  });
}

/**
 * Confirmed payments fill instalments in order (FR-7.1): returns how much of
 * each instalment is paid, plus any amount paid beyond the total.
 */
export function allocatePaid(instalmentAmounts: MoneyInput[], paidTotal: MoneyInput) {
  let left = toCents(paidTotal);
  const paid = instalmentAmounts.map((a) => {
    const amount = toCents(a);
    const take = left <= 0n ? 0n : left >= amount ? amount : left;
    left -= take;
    return fromCents(take);
  });
  return { paid, overpaid: fromCents(left > 0n ? left : 0n) };
}

/**
 * The amount of a payment that counts towards an enrolment's fee, in the
 * enrolment's currency (FR-7.3). Same currency: the amount itself. LKR
 * enrolment: the LKR value. Otherwise: the LKR value at the enrolment
 * currency's rate, rounded half up to the cent.
 */
export function appliedAmount(p: {
  amount: MoneyInput;
  currency: string;
  amountLkr: MoneyInput;
  enrolmentCurrency: string;
  enrolmentRateToLkr?: MoneyInput | null;
}): string {
  if (p.currency === p.enrolmentCurrency) return fromCents(toCents(p.amount));
  if (p.enrolmentCurrency === "LKR") return fromCents(toCents(p.amountLkr));
  if (!p.enrolmentRateToLkr) throw new RangeError(`No ${p.enrolmentCurrency} rate to convert with`);
  return divideMoney(p.amountLkr, p.enrolmentRateToLkr);
}

/** amount × rate, rounded half up to the cent (rate has up to 6 decimals). */
export function multiplyByRate(amount: MoneyInput, rate: MoneyInput): string {
  const r = rateMicros(rate);
  const product = toCents(amount) * r; // cents × 1e6
  return fromCents((product + 500_000n) / 1_000_000n);
}

/** amount ÷ rate, rounded half up to the cent. */
export function divideMoney(amount: MoneyInput, rate: MoneyInput): string {
  const r = rateMicros(rate);
  if (r === 0n) throw new RangeError("Rate must be positive");
  const scaled = toCents(amount) * 1_000_000n;
  return fromCents((scaled * 2n + r) / (2n * r));
}

/** "300.123456" -> 300123456n (rate × 1e6). */
export function rateMicros(rate: MoneyInput): bigint {
  const m = /^(\d+)(?:\.(\d{1,6}))?$/.exec(rate.toString().trim());
  if (!m) throw new RangeError(`Invalid rate: ${rate.toString()}`);
  return BigInt(m[1]!) * 1_000_000n + BigInt((m[2] ?? "").padEnd(6, "0"));
}

/** Sum decimal strings exactly. */
export function sumMoney(values: MoneyInput[]): string {
  return fromCents(values.reduce<bigint>((t, v) => t + toCents(v), 0n));
}

export function subtractMoney(a: MoneyInput, b: MoneyInput): string {
  return fromCents(toCents(a) - toCents(b));
}

/**
 * FR-4.1 columns "1st, 2nd, Final payment": plan 1 fills only the first,
 * plan 2 the first and final, plan 3 all three.
 */
export function paymentSlots<T>(instalments: T[]): [T | undefined, T | undefined, T | undefined] {
  const n = instalments.length;
  return [
    instalments[0],
    n === 3 ? instalments[1] : undefined,
    n > 1 ? instalments[n - 1] : undefined,
  ];
}

/**
 * O-5: an enrolment's instalment due dates default from its batch. Plan 1 uses
 * the first date, plan 2 the first and final, plan 3 all three (the same
 * columns as FR-4.1).
 */
export function defaultDueDates(
  plan: number,
  batch: { first: Date | null; second: Date | null; final: Date | null },
): (Date | null)[] {
  if (plan === 1) return [batch.first];
  if (plan === 2) return [batch.first, batch.final];
  return [batch.first, batch.second, batch.final];
}

/** Paid towards a fee: confirmed payments minus refunds, in the enrolment currency (FR-4.5, FR-7.7). */
export function netPaid(confirmed: MoneyInput, refunded: MoneyInput): string {
  return subtractMoney(confirmed, refunded);
}

/** A balance never shows below zero; anything paid beyond the fee is "overpaid". */
export function balanceOf(net: MoneyInput, paid: MoneyInput) {
  const diff = toCents(net) - toCents(paid);
  return { balance: fromCents(diff > 0n ? diff : 0n), overpaid: fromCents(diff < 0n ? -diff : 0n) };
}
