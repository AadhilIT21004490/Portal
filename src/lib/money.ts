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
