/** Currencies a payment can be recorded in (FR-7.2). "Other" lets ACL type a code. */
export const PAYMENT_CURRENCIES = ["LKR", "SAR", "AED", "USD", "QAR", "OMR", "KWD", "BHD"] as const;

export type PaymentCurrency = (typeof PAYMENT_CURRENCIES)[number];

/** All reporting totals are in LKR (FR-2.2, FR-7.6, FR-8.2). */
export const BASE_CURRENCY = "LKR";

export function isKnownCurrency(code: string): code is PaymentCurrency {
  return (PAYMENT_CURRENCIES as readonly string[]).includes(code);
}
