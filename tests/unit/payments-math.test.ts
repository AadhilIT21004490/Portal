import { describe, expect, it } from "vitest";
import {
  appliedAmount,
  divideMoney,
  FEE_LABEL,
  feeInstalment,
  multiplyByRate,
  netFee,
  rateMicros,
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

describe("one course fee, no payment plans (FR-7.1)", () => {
  it("the enrolment owes the whole net fee as one row", () => {
    expect(feeInstalment("85000")).toEqual({ number: 1, label: FEE_LABEL, amount: "85000.00" });
    expect(feeInstalment(netFee("85000", "5000.50")).amount).toBe("79999.50");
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
