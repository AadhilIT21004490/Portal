import { describe, expect, it } from "vitest";
import { csvCell, fileSlug, safeText, toCsv } from "@/server/exports";

describe("spreadsheet exports (FR-4.6)", () => {
  it("neutralises formula injection in text cells", () => {
    for (const bad of ['=HYPERLINK("x")', "+1", "-2+3", "@SUM(A1)", "\tcmd"])
      expect(safeText(bad).startsWith("'")).toBe(true);
    expect(safeText("Nimal Perera")).toBe("Nimal Perera");
  });

  it("quotes commas, quotes and newlines", () => {
    expect(csvCell('Colombo, "LK"')).toBe('"Colombo, ""LK"""');
    expect(csvCell("a\nb")).toBe('"a\nb"');
    expect(csvCell(null)).toBe("");
    expect(csvCell("85000.00")).toBe("85000.00");
  });

  it("writes a BOM and CRLF lines", () => {
    expect(toCsv(["Name", "Paid"], [["A", "1.00"]])).toBe("\uFEFFName,Paid\r\nA,1.00\r\n");
  });

  it("makes safe file names", () => {
    expect(fileSlug("Nov 2026 APC")).toBe("Nov-2026-APC");
    expect(fileSlug('../"x"')).toBe("x");
    expect(fileSlug("///")).toBe("export");
  });
});
