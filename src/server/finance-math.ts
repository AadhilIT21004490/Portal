import { fromCents, toCents, type MoneyInput } from "@/lib/money";

/**
 * Finance arithmetic (FR-8.2, FR-8.3): cents as bigint, never JS numbers
 * (NFR-5.1). Pure, so it is unit tested.
 */

/** Percent text ("30", "24.5", "17.25") as hundredths of a percent. */
export function percentBasis(percent: string): bigint {
  const m = /^(\d{1,3})(?:\.(\d{1,2}))?$/.exec(percent.trim());
  if (!m) throw new Error(`Bad percent: ${percent}`);
  return BigInt(m[1]!) * 100n + BigInt((m[2] ?? "").padEnd(2, "0"));
}

/**
 * FR-8.3: estimated tax on positive profit only, rounded half up to the cent.
 * Null when no rate is set yet (O-1).
 */
export function taxOn(profit: MoneyInput, percent: string | null): string | null {
  if (percent === null) return null;
  const cents = toCents(profit);
  if (cents <= 0n) return "0.00";
  // cents × basis / 10 000, rounded half up.
  return fromCents((cents * percentBasis(percent) + 5_000n) / 10_000n);
}

export interface FinanceLine {
  /** Confirmed payments in LKR (locked rates). */
  received: string;
  /** Refunds in LKR. */
  refunded: string;
  /** Expenses in LKR. */
  expenses: string;
}

export interface FinanceFigures {
  received: string;
  refunded: string;
  /** FR-8.2: received minus refunded. */
  income: string;
  expenses: string;
  profit: string;
  tax: string | null;
  afterTax: string;
}

/** Income, profit, tax and profit after tax from received, refunded and expenses. */
export function financeFigures(line: FinanceLine, taxPercent: string | null): FinanceFigures {
  const income = toCents(line.received) - toCents(line.refunded);
  const profit = income - toCents(line.expenses);
  const tax = taxOn(fromCents(profit), taxPercent);
  return {
    received: fromCents(toCents(line.received)),
    refunded: fromCents(toCents(line.refunded)),
    income: fromCents(income),
    expenses: fromCents(toCents(line.expenses)),
    profit: fromCents(profit),
    tax,
    afterTax: fromCents(profit - toCents(tax ?? "0")),
  };
}

/** Sum of money strings. */
export function addMoney(values: MoneyInput[]): string {
  return fromCents(values.reduce<bigint>((s, v) => s + toCents(v), 0n));
}
