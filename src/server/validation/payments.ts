import { z } from "zod";
import { PAYMENT_CURRENCIES } from "@/lib/currency";
import { parseDateInput } from "@/lib/dates";
import { parseMoneyInput, toCents } from "@/lib/money";

/**
 * Payment, refund and fee forms (FR-4.5, FR-7.1 to FR-7.3, NFR-5.2). Pure and
 * unit tested; the services repeat the business checks that need the database.
 */

const blank = (v: unknown) => (typeof v === "string" && v.trim() === "" ? undefined : v);

const optionalText = (max: number) => z.preprocess(blank, z.string().trim().max(max).optional());

/** A positive amount such as "42,500" or "300.50". */
export const positiveMoney = (label: string) =>
  z.string({ error: `Enter the ${label}` }).transform((v, ctx) => {
    const p = parseMoneyInput(v);
    if (p === null || toCents(p) <= 0n) {
      ctx.addIssue({ code: "custom", message: `Enter the ${label}, e.g. 25,000` });
      return z.NEVER;
    }
    return p;
  });

/** Zero or more (discounts). Blank means 0. */
export const moneyOrZero = (label: string) =>
  z.preprocess(
    (v) => (blank(v) === undefined ? "0" : v),
    z.string().transform((v, ctx) => {
      const p = parseMoneyInput(v);
      if (p === null) {
        ctx.addIssue({ code: "custom", message: `Enter the ${label} as an amount` });
        return z.NEVER;
      }
      return p;
    }),
  );

/** Rate to LKR, up to 6 decimals ("80.25"); thousands separators allowed. */
export const rateText = z.preprocess(
  (v) => (typeof v === "string" ? v.replace(/,/g, "").trim() : v),
  z
    .string()
    .regex(/^\d{1,8}(\.\d{1,6})?$/, "Enter the rate to LKR, e.g. 80.25")
    .refine((v) => Number(v) > 0, "The rate must be more than 0"),
);

/** A past or present calendar date (tomorrow allowed for time-zone slack). */
export const pastDate = (label: string) =>
  z.string({ error: `Enter the ${label}` }).transform((v, ctx) => {
    const d = parseDateInput(v);
    if (!d || d.getTime() > Date.now() + 24 * 3600_000) {
      ctx.addIssue({ code: "custom", message: `Enter the ${label} (not in the future)` });
      return z.NEVER;
    }
    return d;
  });

const optionalDate = (label: string) =>
  z.preprocess(
    blank,
    z
      .string()
      .optional()
      .transform((v, ctx) => {
        if (v === undefined) return null;
        const d = parseDateInput(v);
        if (!d) {
          ctx.addIssue({ code: "custom", message: `Enter a valid ${label}` });
          return z.NEVER;
        }
        return d;
      }),
  );

const currency = z.enum(PAYMENT_CURRENCIES, { error: "Choose the currency" });

/** Non-LKR money needs its rate; LKR is always 1 (FR-7.3). */
function withRate<T extends { currency: string; rateToLkr?: string }>(v: T, ctx: z.RefinementCtx) {
  if (v.currency !== "LKR" && !v.rateToLkr)
    ctx.addIssue({
      code: "custom",
      path: ["rateToLkr"],
      message: `Enter the ${v.currency} to LKR rate`,
    });
}

/** FR-7.2: a payment ACL records. Confirmed on save, rate locked (FR-7.3). */
export const paymentFormSchema = z
  .object({
    instalmentNo: z.preprocess(blank, z.coerce.number().int().min(1).max(3).optional()),
    amount: positiveMoney("amount paid"),
    currency,
    rateToLkr: z.preprocess(blank, rateText.optional()),
    paidOn: pastDate("payment date"),
    method: optionalText(60),
    bankName: optionalText(80),
    receiptNo: optionalText(60),
  })
  .superRefine(withRate);

export type PaymentFormInput = z.output<typeof paymentFormSchema>;

/**
 * FR-15.4: a student's Pay & upload. No rate: the Settings rate is suggested
 * and ACL sets and locks the real one when confirming (FR-7.7). The draft key
 * names the receipts the student attached before submitting.
 */
export const studentPaymentSchema = z.object({
  instalmentNo: z.preprocess(blank, z.coerce.number().int().min(1).max(3).optional()),
  amount: positiveMoney("amount you paid"),
  currency,
  paidOn: pastDate("payment date"),
  method: z.string({ error: "Choose how you paid" }).trim().min(1, "Choose how you paid").max(60),
  bankName: optionalText(80),
  receiptNo: optionalText(60),
  draftKey: z.uuid({ error: "Reload the page and try again" }),
});

export type StudentPaymentInput = z.output<typeof studentPaymentSchema>;

/** FR-4.5: money paid back. "withdraw" also ends the enrolment. */
export const refundFormSchema = z
  .object({
    amount: positiveMoney("refund amount"),
    currency,
    rateToLkr: z.preprocess(blank, rateText.optional()),
    refundedOn: pastDate("refund date"),
    method: optionalText(60),
    reason: z.string({ error: "Give the reason" }).trim().min(3, "Give the reason").max(500),
    withdraw: z.preprocess((v) => v === "on" || v === "true" || v === true, z.boolean()),
  })
  .superRefine(withRate);

export type RefundFormInput = z.output<typeof refundFormSchema>;

/** Confirming a student upload: the rate is set (and locked) now (FR-7.7). */
export const confirmFormSchema = z.object({
  rateToLkr: z.preprocess(blank, rateText.optional()),
  note: optionalText(500),
});

export const rejectFormSchema = z.object({
  note: z.string({ error: "Tell the student why" }).trim().min(3, "Tell the student why").max(500),
});

/** NFR-5.2: the logged admin override of a locked rate. */
export const rateOverrideSchema = z.object({
  rateToLkr: rateText,
  reason: z.string({ error: "Give the reason" }).trim().min(5, "Give the reason").max(500),
});

/** Details that never touch money; editable on any payment. */
export const paymentDetailsSchema = z.object({
  instalmentNo: z.preprocess(blank, z.coerce.number().int().min(1).max(3).optional()),
  paidOn: pastDate("payment date"),
  method: optionalText(60),
  bankName: optionalText(80),
  receiptNo: optionalText(60),
});

export const archivePaymentSchema = z.object({
  reason: z.string({ error: "Give the reason" }).trim().min(5, "Give the reason").max(500),
});

/** FR-7.1, FR-7.4: change an enrolment's fee, discount and plan; instalments are re-split. */
export const feePlanSchema = z
  .object({
    fee: positiveMoney("course fee"),
    discountAmount: moneyOrZero("discount"),
    discountNote: optionalText(200),
    plan: z.coerce.number().int().min(1).max(3),
  })
  .superRefine((v, ctx) => {
    if (toCents(v.discountAmount) > toCents(v.fee))
      ctx.addIssue({
        code: "custom",
        path: ["discountAmount"],
        message: "The discount is more than the fee",
      });
  });

/** O-5: per-student due dates, one per instalment ("due1".."due3"). */
export const dueDatesSchema = z.object({
  due1: optionalDate("due date"),
  due2: optionalDate("due date"),
  due3: optionalDate("due date"),
});

/** Batch defaults (O-5): must run in order. Used by the batch form. */
export function dueDatesInOrder(dates: (Date | null)[]): boolean {
  const set = dates.filter((d): d is Date => !!d);
  return set.every((d, i) => i === 0 || set[i - 1]!.getTime() <= d.getTime());
}
