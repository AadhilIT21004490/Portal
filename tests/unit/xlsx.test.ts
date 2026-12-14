import ExcelJS from "exceljs";
import { describe, expect, it } from "vitest";
import { tableExportName } from "@/server/table-exports";
import { sheetCell, sheetName, toXlsx } from "@/server/xlsx";

describe("sheetName", () => {
  it("drops characters Excel refuses and keeps 31 characters", () => {
    const taken = new Set<string>();
    expect(sheetName("Payments [Jan]/2026: all?", taken)).toBe("Payments Jan 2026 all");
    expect(sheetName("x".repeat(40), taken)).toHaveLength(31);
  });

  it("makes repeated names unique, ignoring case", () => {
    const taken = new Set<string>();
    expect(sheetName("Refunds", taken)).toBe("Refunds");
    expect(sheetName("refunds", taken)).toBe("refunds (2)");
    expect(sheetName("", taken)).toBe("Sheet");
  });

  it("avoids the reserved History name and edge apostrophes", () => {
    const taken = new Set<string>();
    expect(sheetName("History", taken)).toBe("History list");
    expect(sheetName("'Q1'", taken)).toBe("Q1");
  });
});

describe("sheetCell", () => {
  it("writes money, number and rate columns as numbers", () => {
    expect(sheetCell("85000.00", "money")).toBe(85000);
    expect(sheetCell("-1250.50", "money")).toBe(-1250.5);
    expect(sheetCell("301.250000", "rate")).toBe(301.25);
    expect(sheetCell(3, "number")).toBe(3);
  });

  it("keeps non-numeric text in numeric columns, formula-safe", () => {
    expect(sheetCell("Not set", "rate")).toBe("Not set");
    expect(sheetCell("=1+1", "money")).toBe("'=1+1");
  });

  it("neutralises formulas in text and leaves blanks empty", () => {
    expect(sheetCell('=HYPERLINK("x")')).toBe('\'=HYPERLINK("x")');
    expect(sheetCell("+94 77 123 4567")).toBe("'+94 77 123 4567");
    expect(sheetCell("0771234567")).toBe("0771234567");
    expect(sheetCell(null)).toBeNull();
    expect(sheetCell("")).toBeNull();
  });
});

describe("toXlsx", () => {
  it("writes a bold header, the rows, a bold totals row and numeric money", async () => {
    const buf = await toXlsx([
      {
        name: "Payments",
        columns: [{ header: "Student" }, { header: "LKR", kind: "money" }],
        rows: [
          ["Amaya Perera", "45000.00"],
          ["@risky", "5000.50"],
        ],
        totals: ["Total", "50000.50"],
      },
      { name: "Payments", columns: [{ header: "Empty" }], rows: [] },
    ]);
    const wb = new ExcelJS.Workbook();
    await wb.xlsx.load(buf.buffer as ArrayBuffer);
    const ws = wb.getWorksheet("Payments")!;
    expect(ws.getRow(1).values).toEqual([undefined, "Student", "LKR"]);
    expect(ws.getRow(1).font?.bold).toBe(true);
    expect(ws.getCell("B2").value).toBe(45000);
    expect(ws.getCell("A3").value).toBe("'@risky");
    expect(ws.getCell("B4").value).toBe(50000.5);
    expect(ws.getRow(4).font?.bold).toBe(true);
    expect(ws.getColumn(2).numFmt).toBe("#,##0.00");
    expect(wb.getWorksheet("Payments (2)")).toBeDefined();
  });
});

describe("tableExportName", () => {
  it("accepts only the registered tables", () => {
    expect(tableExportName.safeParse("payments").success).toBe(true);
    expect(tableExportName.safeParse("batch-payments").success).toBe(true);
    expect(tableExportName.safeParse("constructor").success).toBe(false);
    expect(tableExportName.safeParse("../finance").success).toBe(false);
  });
});
