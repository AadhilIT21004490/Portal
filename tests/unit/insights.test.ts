import { describe, expect, it } from "vitest";
import { HEARD_FROM } from "@/lib/registration";
import { SOURCE_GROUPS } from "@/lib/insights";
import { collectionRate, countShare, moneyShare } from "@/server/insights-math";
import { overdueAge } from "@/server/status";

const day = (s: string) => new Date(`${s}T00:00:00Z`);

describe("insight ratios (FR-2.7)", () => {
  it("gives one decimal, rounded, and nothing when there is no total", () => {
    expect(countShare(18, 24)).toBe(75);
    expect(countShare(1, 3)).toBe(33.3);
    expect(countShare(2, 3)).toBe(66.7);
    expect(countShare(0, 0)).toBeNull();
  });

  it("gives the margin of a profit and a loss, and none without income", () => {
    expect(moneyShare("25000.00", "100000.00")).toBe(25);
    expect(moneyShare("-50000.00", "100000.00")).toBe(-50);
    expect(moneyShare("-1.00", "3.00")).toBe(-33.3);
    expect(moneyShare("-500.00", "0.00")).toBeNull();
    expect(moneyShare("100.00", "-20.00")).toBeNull();
  });

  it("counts as collected only what is no longer owed", () => {
    expect(collectionRate("90000.00", "30000.00")).toBe(66.7);
    expect(collectionRate("90000.00", "0.00")).toBe(100);
    expect(collectionRate("0.00", "0.00")).toBeNull();
  });
});

describe("overdue age (FR-2.7)", () => {
  const today = day("2027-03-31");
  it("starts the day after the due date and steps after 30 and 60 days", () => {
    expect(overdueAge(day("2027-04-01"), today)).toBeNull();
    expect(overdueAge(day("2027-03-31"), today)).toBeNull();
    expect(overdueAge(day("2027-03-30"), today)).toBe("1–30 days");
    expect(overdueAge(day("2027-03-01"), today)).toBe("1–30 days");
    expect(overdueAge(day("2027-02-28"), today)).toBe("31–60 days");
    expect(overdueAge(day("2027-01-30"), today)).toBe("31–60 days");
    expect(overdueAge(day("2027-01-29"), today)).toBe("Over 60 days");
  });
});

it("groups only answers the registration form offers", () => {
  for (const g of SOURCE_GROUPS) for (const s of g.sources) expect(HEARD_FROM).toContain(s);
});
