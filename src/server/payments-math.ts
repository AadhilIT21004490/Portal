import { fromCents, toCents, type MoneyInput } from "@/lib/money";

/**
 * Payment maths (FR-7.1, FR-7.3, FR-7.4). Pure and unit tested (NFR-6.3).
 * All arithmetic is in whole cents (bigint); results are decimal strings.
 */

/**
 * FR-7.1: no payment plans. A student pays any amount, any number of times,
 * towards one course fee; whatever is left is the balance due. Each enrolment
 * keeps one instalment row for the fee, which carries its due date and the
 * reminder stamps.
 */
export const FEE_LABEL = "Course fee";

/** Fee after discount, never below zero. */
export function netFee(fee: MoneyInput, discount: MoneyInput = "0"): string {
  const net = toCents(fee) - toCents(discount);
  return fromCents(net < 0n ? 0n : net);
}

/** The enrolment's one instalment row: the whole net fee. */
export function feeInstalment(net: MoneyInput) {
  return { number: 1, label: FEE_LABEL, amount: fromCents(toCents(net)) };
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

/** Paid towards a fee: confirmed payments minus refunds, in the enrolment currency (FR-4.5, FR-7.7). */
export function netPaid(confirmed: MoneyInput, refunded: MoneyInput): string {
  return subtractMoney(confirmed, refunded);
}

/** A balance never shows below zero; anything paid beyond the fee is "overpaid". */
export function balanceOf(net: MoneyInput, paid: MoneyInput) {
  const diff = toCents(net) - toCents(paid);
  return { balance: fromCents(diff > 0n ? diff : 0n), overpaid: fromCents(diff < 0n ? -diff : 0n) };
}
