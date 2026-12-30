import { describe, expect, it } from "vitest";
import { rateDecision, rateMove, ratesFromFeed } from "@/server/exchange-rate-feed";

const now = new Date("2026-12-31T02:00:00Z");
const feed = (over: object = {}) => ({
  result: "success",
  base_code: "USD",
  time_last_update_unix: Date.parse("2026-12-31T00:02:00Z") / 1000,
  rates: { USD: 1, LKR: 300, SAR: 3.75, KWD: 0.3 },
  ...over,
});

describe("ratesFromFeed (FR-14.3)", () => {
  it("turns per-dollar rates into LKR per unit with 6 decimals", () => {
    expect(ratesFromFeed(feed(), ["USD", "SAR", "KWD"], now)).toEqual({
      USD: "300.000000",
      SAR: "80.000000",
      KWD: "1000.000000",
    });
  });
  it("rounds to 6 decimals", () => {
    const rates = { LKR: 100, SAR: 3 };
    expect(ratesFromFeed(feed({ rates }), ["SAR"], now)).toEqual({ SAR: "33.333333" });
  });
  it("refuses a missing currency, bad values, an error answer and stale data", () => {
    expect(() => ratesFromFeed(feed(), ["AED"], now)).toThrow("no AED rate");
    expect(() => ratesFromFeed(feed({ rates: { LKR: 0, SAR: 1 } }), ["SAR"], now)).toThrow();
    expect(() => ratesFromFeed({ result: "error" }, ["SAR"], now)).toThrow();
    expect(() => ratesFromFeed(null, ["SAR"], now)).toThrow();
    const old = Date.parse("2026-12-27T00:00:00Z") / 1000;
    expect(() => ratesFromFeed(feed({ time_last_update_unix: old }), ["SAR"], now)).toThrow(
      "3 days",
    );
  });
});

describe("rateDecision (FR-14.3)", () => {
  it("applies moves up to 5% and holds bigger ones, both ways", () => {
    expect(rateDecision(null, "80.000000")).toBe("apply");
    expect(rateDecision("80.000000", "80")).toBe("unchanged");
    expect(rateDecision("80.000000", "84.000000")).toBe("apply");
    expect(rateDecision("80.000000", "84.000001")).toBe("hold");
    expect(rateDecision("80.000000", "76.000000")).toBe("apply");
    expect(rateDecision("80.000000", "75.999999")).toBe("hold");
  });
  it("shows the move", () => {
    expect(rateMove("80", "88")).toBe("+10.0%");
    expect(rateMove("80", "72")).toBe("-10.0%");
  });
});
