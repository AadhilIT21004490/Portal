import { describe, expect, it } from "vitest";
import { colomboToday, instalmentStatus } from "@/server/status";

const day = (ymd: string) => new Date(`${ymd}T00:00:00Z`);
const today = day("2026-12-08");

describe("Colombo calendar date (NFR-5.4)", () => {
  it("rolls over at midnight Sri Lanka time, not UTC", () => {
    // 18:29 UTC = 23:59 in Colombo; 18:30 UTC = 00:00 next day.
    expect(colomboToday(new Date("2026-12-08T18:29:00Z"))).toEqual(day("2026-12-08"));
    expect(colomboToday(new Date("2026-12-08T18:30:00Z"))).toEqual(day("2026-12-09"));
  });
});

describe("instalment status (FR-7.1, FR-7.5)", () => {
  it("is Paid when fully covered, even after the due date", () => {
    expect(
      instalmentStatus({ amount: "100", paid: "100", dueDate: day("2026-01-01") }, today),
    ).toBe("Paid");
  });

  it("is Overdue when unpaid after the due date", () => {
    expect(instalmentStatus({ amount: "100", paid: "0", dueDate: day("2026-12-07") }, today)).toBe(
      "Overdue",
    );
    expect(instalmentStatus({ amount: "100", paid: "40", dueDate: day("2026-12-07") }, today)).toBe(
      "Overdue",
    );
  });

  it("is not overdue on the due date itself", () => {
    expect(instalmentStatus({ amount: "100", paid: "0", dueDate: today }, today)).toBe("Due");
  });

  it("is Part paid or Due before the due date, or with no due date", () => {
    expect(instalmentStatus({ amount: "100", paid: "40", dueDate: day("2026-12-31") }, today)).toBe(
      "Part paid",
    );
    expect(instalmentStatus({ amount: "100", paid: "0", dueDate: null }, today)).toBe("Due");
  });
});
