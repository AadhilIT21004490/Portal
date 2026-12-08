/**
 * Money display without floating point (NFR-5.1, NFR-4.4).
 * Amounts arrive as decimal strings or Prisma.Decimal (anything whose toString()
 * gives a plain decimal). JS numbers are refused so a float can never sneak in.
 */

export type MoneyInput = string | { toString(): string };

const DECIMAL = /^(-)?(\d+)(?:\.(\d+))?$/;

/** Parse a decimal string into whole cents, rounding half away from zero. */
export function toCents(amount: MoneyInput): bigint {
  if (typeof amount === "number") throw new TypeError("Money must not be a JS number");
  const text = amount.toString().trim();
  const m = DECIMAL.exec(text);
  if (!m) throw new RangeError(`Invalid money amount: ${text}`);
  const [, sign, whole = "0", frac = ""] = m;
  let cents = BigInt(whole) * 100n + BigInt((frac + "00").slice(0, 2));
  if (frac.length > 2 && Number(frac[2]) >= 5) cents += 1n;
  return sign ? -cents : cents;
}

function groupThousands(digits: string): string {
  return digits.replace(/\B(?=(\d{3})+(?!\d))/g, ",");
}

/** "50000" -> "50,000.00" */
export function formatAmount(amount: MoneyInput): string {
  const cents = toCents(amount);
  const negative = cents < 0n;
  const abs = negative ? -cents : cents;
  const whole = groupThousands((abs / 100n).toString());
  const frac = (abs % 100n).toString().padStart(2, "0");
  return `${negative ? "-" : ""}${whole}.${frac}`;
}

/** ("50000", "LKR") -> "LKR 50,000.00" */
export function formatMoney(amount: MoneyInput, currency: string): string {
  return `${currency} ${formatAmount(amount)}`;
}

/**
 * Parse an amount typed into a form ("50,000", "LKR 50000.5", " 300 ") into a
 * plain decimal string with two places ("50000.00"). Returns null when it is not
 * a non-negative amount with at most two decimals that fits NUMERIC(14,2).
 */
export function parseMoneyInput(text: string): string | null {
  const cleaned = text
    .trim()
    .replace(/^[A-Za-z]{3}\s*/, "")
    .replace(/[,\s]/g, "");
  const m = /^(\d{1,12})(?:\.(\d{1,2}))?$/.exec(cleaned);
  if (!m) return null;
  const whole = m[1]!.replace(/^0+(?=\d)/, "");
  return `${whole}.${(m[2] ?? "").padEnd(2, "0")}`;
}

/** Whole cents -> "1234.50" (the inverse of toCents, for writing NUMERIC columns). */
export function fromCents(cents: bigint): string {
  const negative = cents < 0n;
  const abs = negative ? -cents : cents;
  return `${negative ? "-" : ""}${abs / 100n}.${(abs % 100n).toString().padStart(2, "0")}`;
}
