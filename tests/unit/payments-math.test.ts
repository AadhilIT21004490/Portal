import { describe, expect, it } from "vitest";
import {
  allocatePaid,
  appliedAmount,
  divideMoney,
  multiplyByRate,
  netFee,
  paymentSlots,
  rateMicros,
  splitInstalments,
  subtractMoney,
  sumMoney,
} from "@/server/payments-math";

describe("net fee (FR-7.1)", () => {
  it("subtracts the discount and never goes below zero", () => {
    expect(netFee("85000.00", "5000")).toBe("80000.00");
    expect(netFee("1000", "1500")).toBe("0.00");
    expect(netFee("1000")).toBe("1000.00");
  });
});

describe("instalment splits (FR-7.1)", () => {
  it("plan 1 is one full payment", () => {
    expect(splitInstalments("85000", 1)).toEqual([
      { number: 1, label: "Full payment", amount: "85000.00" },
    ]);
  });

  it("plan 2 is 50/50 with advance and final labels", () => {
    const s = splitInstalments("85000", 2);
    expect(s.map((i) => i.amount)).toEqual(["42500.00", "42500.00"]);
    expect(s.map((i) => i.label)).toEqual(["1st payment (advance)", "Final payment"]);
  });

  it("plan 3 is 40/30/30", () => {
    expect(splitInstalments("100000", 3).map((i) => i.amount)).toEqual([
      "40000.00",
      "30000.00",
      "30000.00",
    ]);
  });

  it("gives the rounding remainder to the last instalment so the total is exact", () => {
    const s = splitInstalments("1000.01", 3);
    expect(s.map((i) => i.amount)).toEqual(["400.00", "300.00", "300.01"]);
    expect(sumMoney(s.map((i) => i.amount))).toBe("1000.01");
    const odd = splitInstalments("0.03", 2);
    expect(odd.map((i) => i.amount)).toEqual(["0.01", "0.02"]);
  });

  it("refuses unknown plans", () => {
    expect(() => splitInstalments("100", 4)).toThrow(RangeError);
  });
});

describe("allocating paid money to instalments (FR-7.1)", () => {
  const amounts = ["40000.00", "30000.00", "30000.00"];

  it("fills instalments in order", () => {
    expect(allocatePaid(amounts, "55000").paid).toEqual(["40000.00", "15000.00", "0.00"]);
  });

  it("reports an overpayment", () => {
    expect(allocatePaid(amounts, "100000.50")).toEqual({
      paid: ["40000.00", "30000.00", "30000.00"],
      overpaid: "0.50",
    });
  });

  it("handles nothing paid", () => {
    expect(allocatePaid(amounts, "0")).toEqual({
      paid: ["0.00", "0.00", "0.00"],
      overpaid: "0.00",
    });
  });
});

describe("currency conversion (FR-7.3)", () => {
  it("parses rates with up to 6 decimals", () => {
    expect(rateMicros("300.123456")).toBe(300123456n);
    expect(rateMicros("81")).toBe(81000000n);
    expect(() => rateMicros("1.1234567")).toThrow(RangeError);
    expect(() => rateMicros("-3")).toThrow(RangeError);
  });

  it("multiplies and divides with half-up rounding to the cent", () => {
    expect(multiplyByRate("100.00", "300.5")).toBe("30050.00");
    expect(multiplyByRate("0.01", "0.5")).toBe("0.01"); // 0.005 rounds up
    expect(divideMoney("30050.00", "300.5")).toBe("100.00");
    expect(divideMoney("100", "3")).toBe("33.33");
    expect(divideMoney("200", "3")).toBe("66.67");
    expect(() => divideMoney("1", "0")).toThrow(RangeError);
  });

  it("counts a same-currency payment at face value", () => {
    expect(
      appliedAmount({
        amount: "250",
        currency: "USD",
        amountLkr: "75000",
        enrolmentCurrency: "USD",
      }),
    ).toBe("250.00");
  });

  it("counts a foreign payment on an LKR enrolment at its LKR value", () => {
    expect(
      appliedAmount({
        amount: "100",
        currency: "AED",
        amountLkr: "8100.00",
        enrolmentCurrency: "LKR",
      }),
    ).toBe("8100.00");
  });

  it("converts through LKR for a payment in a third currency", () => {
    expect(
      appliedAmount({
        amount: "100",
        currency: "AED",
        amountLkr: "8100.00",
        enrolmentCurrency: "USD",
        enrolmentRateToLkr: "300",
      }),
    ).toBe("27.00");
    expect(() =>
      appliedAmount({ amount: "1", currency: "AED", amountLkr: "81", enrolmentCurrency: "USD" }),
    ).toThrow(RangeError);
  });
});

describe("sums", () => {
  it("adds and subtracts decimal strings exactly", () => {
    expect(sumMoney(["0.10", "0.20", "0.30"])).toBe("0.60");
    expect(sumMoney([])).toBe("0.00");
    expect(subtractMoney("100", "100.01")).toBe("-0.01");
  });
});

describe("FR-4.1 payment columns", () => {
  it("plan 1 fills the 1st column only", () => {
    expect(paymentSlots(["a"])).toEqual(["a", undefined, undefined]);
  });
  it("plan 2 fills 1st and Final, not 2nd", () => {
    expect(paymentSlots(["a", "b"])).toEqual(["a", undefined, "b"]);
  });
  it("plan 3 fills all three", () => {
    expect(paymentSlots(["a", "b", "c"])).toEqual(["a", "b", "c"]);
  });
});
