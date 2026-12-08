import { describe, expect, it } from "vitest";
import { addMoney, financeFigures, percentBasis, taxOn } from "@/server/finance-math";
import { readAccess, canUpload } from "@/server/files-policy";
import { expenseEditSchema, expenseSchema } from "@/server/validation/finance";

describe("tax (FR-8.3)", () => {
  it("reads the rate as hundredths of a percent", () => {
    expect(percentBasis("30")).toBe(3000n);
    expect(percentBasis("24.5")).toBe(2450n);
    expect(percentBasis("17.25")).toBe(1725n);
    expect(() => percentBasis("abc")).toThrow();
  });

  it("is estimated on positive profit only", () => {
    expect(taxOn("100000.00", "30")).toBe("30000.00");
    expect(taxOn("0.00", "30")).toBe("0.00");
    expect(taxOn("-5000.00", "30")).toBe("0.00");
  });

  it("rounds half up to the cent", () => {
    expect(taxOn("29127.50", "30")).toBe("8738.25");
    expect(taxOn("0.05", "30")).toBe("0.02"); // 1.5 cents -> 2
    expect(taxOn("0.03", "24.5")).toBe("0.01"); // 0.735 cents -> 1
  });

  it("is null until a rate is set", () => {
    expect(taxOn("1000.00", null)).toBeNull();
  });
});

describe("finance figures (FR-8.2)", () => {
  it("income is received minus refunds; profit is income minus expenses", () => {
    const f = financeFigures(
      { received: "150187.50", refunded: "10000.00", expenses: "111060.00" },
      "30",
    );
    expect(f).toEqual({
      received: "150187.50",
      refunded: "10000.00",
      income: "140187.50",
      expenses: "111060.00",
      profit: "29127.50",
      tax: "8738.25",
      afterTax: "20389.25",
    });
  });

  it("takes no tax off a loss, and leaves profit after tax equal to profit without a rate", () => {
    const loss = financeFigures({ received: "0", refunded: "0", expenses: "86060" }, "30");
    expect(loss.profit).toBe("-86060.00");
    expect(loss.tax).toBe("0.00");
    expect(loss.afterTax).toBe("-86060.00");
    const noRate = financeFigures({ received: "500", refunded: "0", expenses: "0" }, null);
    expect(noRate.tax).toBeNull();
    expect(noRate.afterTax).toBe("500.00");
  });

  it("adds money exactly", () => {
    expect(addMoney(["0.10", "0.20", "60187.50"])).toBe("60187.80");
    expect(addMoney([])).toBe("0.00");
  });
});

describe("expense form (FR-8.1)", () => {
  const base = {
    date: "2026-12-01",
    category: "Rent",
    description: "Office rent",
    amount: "50,000",
    currency: "LKR",
  };

  it("takes an LKR expense with no rate, and General when no course", () => {
    const r = expenseSchema.parse({ ...base, courseId: "general" });
    expect(r.amount).toBe("50000.00");
    expect(r.courseId).toBeUndefined();
    expect(r.rateToLkr).toBeUndefined();
  });

  it("needs a rate for other currencies", () => {
    expect(expenseSchema.safeParse({ ...base, currency: "USD" }).success).toBe(false);
    expect(expenseSchema.safeParse({ ...base, currency: "USD", rateToLkr: "300.50" }).success).toBe(
      true,
    );
  });

  it("refuses unknown categories, future dates and zero amounts", () => {
    expect(expenseSchema.safeParse({ ...base, category: "Holidays" }).success).toBe(false);
    expect(expenseSchema.safeParse({ ...base, date: "2999-01-01" }).success).toBe(false);
    expect(expenseSchema.safeParse({ ...base, amount: "0" }).success).toBe(false);
    expect(expenseSchema.safeParse({ ...base, courseId: "not-a-uuid" }).success).toBe(false);
  });

  it("edits leave the money out", () => {
    const r = expenseEditSchema.parse({ ...base, amount: "1", currency: "USD" });
    expect(r).not.toHaveProperty("amount");
    expect(r).not.toHaveProperty("currency");
  });

  it("keeps expense receipts admin-only", () => {
    expect(readAccess("student", "expense_receipt")).toBe("deny");
    expect(canUpload("student", "expense_receipt")).toBe(false);
    expect(canUpload("admin", "expense_receipt")).toBe(true);
  });
});
