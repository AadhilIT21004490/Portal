import { toCents, type MoneyInput } from "@/lib/money";

/** Ratios for the Insights page (FR-2.7). Pure, so they are unit tested. */

const permille = (part: bigint, total: bigint): number | null => {
  if (total <= 0n) return null;
  const half = part < 0n ? -total / 2n : total / 2n;
  return Number((part * 1000n + half) / total) / 10;
};

/** part ÷ total as a percentage to one decimal, or null when there is nothing to divide by. */
export function countShare(part: number, total: number): number | null {
  return permille(BigInt(part), BigInt(total));
}

/** The same for money, from whole cents (NFR-5.1). May be negative (a loss). */
export function moneyShare(part: MoneyInput, total: MoneyInput): number | null {
  return permille(toCents(part), toCents(total));
}

/**
 * Collection rate: the part of the fees no longer owed. Built from the balances
 * still due, so one student's overpayment cannot hide what another owes.
 */
export function collectionRate(fee: MoneyInput, outstanding: MoneyInput): number | null {
  const total = toCents(fee);
  return permille(total - toCents(outstanding), total);
}
