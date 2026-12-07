import { describe, expect, it } from "vitest";
import { formatDate, formatDateTime, formatMonth, formatTime } from "@/lib/dates";

describe("dates (NFR-4.4, NFR-5.4)", () => {
  it("formats as DD MMM YYYY in Asia/Colombo", () => {
    // 19:00 UTC on 6 Dec is 00:30 on 7 Dec in Colombo (UTC+5:30)
    expect(formatDate("2026-12-06T19:00:00Z")).toBe("07 Dec 2026");
  });

  it("uses Sep, never Sept", () => {
    expect(formatDate("2026-09-15T06:00:00Z")).toBe("15 Sep 2026");
  });

  it("formats time and date-time in Colombo", () => {
    expect(formatTime("2026-12-07T13:00:00Z")).toBe("6:30 PM");
    expect(formatDateTime("2026-12-07T13:00:00Z")).toBe("07 Dec 2026, 6:30 PM");
  });

  it("can show a candidate's own time zone", () => {
    expect(formatDateTime("2026-12-07T13:00:00Z", "Asia/Riyadh")).toBe("07 Dec 2026, 4:00 PM");
  });

  it("formats months for calendar grouping", () => {
    expect(formatMonth("2026-01-31T20:00:00Z")).toBe("Feb 2026");
  });

  it("rejects invalid dates", () => {
    expect(() => formatDate("not a date")).toThrow(RangeError);
  });
});
