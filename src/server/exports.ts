/**
 * Spreadsheet exports (FR-4.6). Pure helpers, unit tested.
 *
 * Cells that start with = + - @ or a tab/carriage return are run as formulas by
 * Excel and Sheets, so text cells get a leading apostrophe (OWASP CSV injection).
 * Money columns are written as plain amounts, never as text with formulas.
 */

export type Cell = string | number | null | undefined;

const FORMULA_START = /^[=+\-@\t\r]/;

/** Neutralise text that a spreadsheet would treat as a formula. */
export function safeText(value: string): string {
  return FORMULA_START.test(value) ? `'${value}` : value;
}

/** One CSV field: formula-safe, quoted when it holds a comma, quote or newline. */
export function csvCell(value: Cell): string {
  if (value === null || value === undefined) return "";
  const s = typeof value === "number" ? String(value) : safeText(value);
  return /[",\r\n]/.test(s) ? `"${s.replace(/"/g, '""')}"` : s;
}

/** CSV with a UTF-8 byte-order mark so Excel opens names with accents correctly. */
export function toCsv(header: string[], rows: Cell[][]): string {
  const lines = [header, ...rows].map((r) => r.map(csvCell).join(","));
  return `\uFEFF${lines.join("\r\n")}\r\n`;
}

/** File name part from a course or batch code: letters, digits and dashes only. */
export function fileSlug(text: string): string {
  return (
    text
      .normalize("NFKD")
      .replace(/[^\w\s-]/g, "")
      .trim()
      .replace(/[\s_]+/g, "-")
      .slice(0, 40) || "export"
  );
}
