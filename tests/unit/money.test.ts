import { describe, expect, it } from "vitest";
import { formatAmount, formatMoney, toCents } from "@/lib/money";

describe("money (NFR-5.1, NFR-4.4)", () => {
  it("formats with currency code and thousands separators", () => {
    expect(formatMoney("50000", "LKR")).toBe("LKR 50,000.00");
    expect(formatMoney("1234567.5", "SAR")).toBe("SAR 1,234,567.50");
    expect(formatAmount("0")).toBe("0.00");
    expect(formatAmount("999")).toBe("999.00");
  });

  it("keeps precision beyond float range", () => {
    expect(formatAmount("123456789012.34")).toBe("123,456,789,012.34");
  });

  it("rounds half away from zero at the third decimal", () => {
    expect(toCents("0.125")).toBe(13n);
    expect(toCents("-0.125")).toBe(-13n);
    expect(toCents("0.124")).toBe(12n);
  });

  it("formats negatives", () => {
    expect(formatMoney("-1500", "LKR")).toBe("LKR -1,500.00");
  });

  it("accepts Decimal-like objects", () => {
    expect(formatAmount({ toString: () => "75000.00" })).toBe("75,000.00");
  });

  it("refuses JS numbers and junk", () => {
    expect(() => toCents(0.1 as unknown as string)).toThrow(TypeError);
    expect(() => toCents("1e5")).toThrow(RangeError);
    expect(() => toCents("12,000")).toThrow(RangeError);
  });
});

describe("parseMoneyInput (NFR-5.1)", () => {
  it("accepts typed amounts and returns two-decimal strings", async () => {
    const { parseMoneyInput } = await import("@/lib/money");
    expect(parseMoneyInput("50,000")).toBe("50000.00");
    expect(parseMoneyInput("LKR 75,000.5")).toBe("75000.50");
    expect(parseMoneyInput(" 0300 ")).toBe("300.00");
    expect(parseMoneyInput("0")).toBe("0.00");
  });

  it("refuses negatives, extra decimals, junk and overflow", async () => {
    const { parseMoneyInput } = await import("@/lib/money");
    for (const bad of ["-1", "1.234", "abc", "", "1e5", "1234567890123"])
      expect(parseMoneyInput(bad)).toBeNull();
  });
});
