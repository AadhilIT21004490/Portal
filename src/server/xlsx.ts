import ExcelJS from "exceljs";
import { safeText, type Cell } from "@/server/exports";

/**
 * Excel workbooks for the table exports (FR-4.6). Text cells are made
 * formula-safe; money, number and rate columns go out as numbers (from the
 * exact decimal strings) so ACL can sum them in Excel.
 */

export type ColumnKind = "text" | "money" | "number" | "rate";

export interface SheetColumn {
  header: string;
  kind?: ColumnKind;
  /** Width in characters; a default by kind when left out. */
  width?: number;
}

export interface Sheet {
  name: string;
  columns: SheetColumn[];
  rows: Cell[][];
  /** A bold totals row under the data. */
  totals?: Cell[];
}

const NUMERIC = /^-?\d+(\.\d+)?$/;
const FORMATS: Record<ColumnKind, string | undefined> = {
  text: "@",
  money: "#,##0.00",
  number: "0",
  rate: "0.000000",
};
const WIDTHS: Record<ColumnKind, number> = { text: 22, money: 16, number: 10, rate: 14 };

/**
 * Excel sheet names: at most 31 characters, none of : \ / ? * [ ], no apostrophe
 * at either end, not the reserved "History", and unique in the book.
 */
export function sheetName(name: string, taken: Set<string>): string {
  const clean =
    name
      .replace(/[:\\/?*[\]]/g, " ")
      .replace(/\s+/g, " ")
      .trim()
      .replace(/^'+|'+$/g, "")
      .slice(0, 31) || "Sheet";
  const base = clean.toLowerCase() === "history" ? "History list" : clean;
  let out = base;
  for (let i = 2; taken.has(out.toLowerCase()); i++) out = `${base.slice(0, 27)} (${i})`;
  taken.add(out.toLowerCase());
  return out;
}

/** One cell as written: numbers for numeric kinds, formula-safe text otherwise. */
export function sheetCell(value: Cell, kind: ColumnKind = "text"): string | number | null {
  if (value === null || value === undefined || value === "") return null;
  if (kind !== "text") {
    if (typeof value === "number") return value;
    if (NUMERIC.test(value)) return Number(value);
  }
  return typeof value === "number" ? String(value) : safeText(value);
}

export async function toXlsx(sheets: Sheet[]): Promise<Uint8Array<ArrayBuffer>> {
  const wb = new ExcelJS.Workbook();
  wb.creator = "ACL Academy Portal";
  wb.created = new Date();
  const taken = new Set<string>();
  for (const s of sheets) {
    const ws = wb.addWorksheet(sheetName(s.name, taken));
    ws.addRow(s.columns.map((c) => c.header)).font = { bold: true };
    const write = (r: Cell[]) => ws.addRow(s.columns.map((c, i) => sheetCell(r[i], c.kind)));
    for (const r of s.rows) write(r);
    if (s.totals) write(s.totals).font = { bold: true };
    s.columns.forEach((c, i) => {
      const col = ws.getColumn(i + 1);
      const kind = c.kind ?? "text";
      col.width = c.width ?? WIDTHS[kind];
      col.numFmt = FORMATS[kind]!;
    });
    ws.getRow(1).numFmt = "@";
    ws.views = [{ state: "frozen", ySplit: 1 }];
  }
  return new Uint8Array((await wb.xlsx.writeBuffer()) as ArrayBuffer);
}

export const XLSX_TYPE = "application/vnd.openxmlformats-officedocument.spreadsheetml.sheet";
