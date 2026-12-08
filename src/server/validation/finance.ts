import { z } from "zod";
import { PAYMENT_CURRENCIES } from "@/lib/currency";
import { EXPENSE_CATEGORIES } from "@/lib/finance";
import { pastDate, positiveMoney, rateText } from "@/server/validation/payments";

/** Expense forms (FR-8.1). Pure and unit tested. */

const blank = (v: unknown) => (typeof v === "string" && v.trim() === "" ? undefined : v);
const optionalText = (max: number) => z.preprocess(blank, z.string().trim().max(max).optional());

/** A course id, or blank / "general" for General. */
const courseId = z.preprocess(
  (v) => (v === "general" ? undefined : blank(v)),
  z.uuid("Choose a course or General").optional(),
);

const details = {
  date: pastDate("expense date"),
  category: z.enum(EXPENSE_CATEGORIES, { error: "Choose a category" }),
  description: z
    .string({ error: "Describe the expense" })
    .trim()
    .min(2, "Describe the expense")
    .max(300),
  courseId,
  method: optionalText(60),
  note: optionalText(1000),
};

/** A new expense: money and its rate, locked once saved (FR-8.1, NFR-5.2). */
export const expenseSchema = z
  .object({
    ...details,
    amount: positiveMoney("amount"),
    currency: z.enum(PAYMENT_CURRENCIES, { error: "Choose the currency" }),
    rateToLkr: z.preprocess(blank, rateText.optional()),
  })
  .superRefine((v, ctx) => {
    if (v.currency !== "LKR" && !v.rateToLkr)
      ctx.addIssue({
        code: "custom",
        path: ["rateToLkr"],
        message: `Enter the ${v.currency} to LKR rate`,
      });
  });
export type ExpenseInput = z.output<typeof expenseSchema>;

/** Editing an expense: everything except the money, which is locked. */
export const expenseEditSchema = z.object(details);
export type ExpenseEditInput = z.output<typeof expenseEditSchema>;
