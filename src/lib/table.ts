import * as React from "react";

/** Shared rules of the admin tables (NFR-2.4). Plain module: pages, services and the browser use it. */

export const TABLE_PAGE_SIZE = 20;

export interface SortOption {
  value: string;
  label: string;
}

/** "Sort by" choices of the lists that page in the database; the orders are in their services. */
export const SORTS = {
  students: [
    { value: "name", label: "Name (A to Z)" },
    { value: "name_desc", label: "Name (Z to A)" },
    { value: "newest", label: "Newest first" },
    { value: "oldest", label: "Oldest first" },
  ],
  registrations: [
    { value: "oldest", label: "Oldest first" },
    { value: "newest", label: "Newest first" },
    { value: "name", label: "Name (A to Z)" },
  ],
  money: [
    { value: "newest", label: "Newest first" },
    { value: "oldest", label: "Oldest first" },
    { value: "high", label: "LKR (high to low)" },
    { value: "low", label: "LKR (low to high)" },
  ],
  audit: [
    { value: "newest", label: "Newest first" },
    { value: "oldest", label: "Oldest first" },
  ],
} as const satisfies Record<string, readonly SortOption[]>;

export type SortOf<K extends keyof typeof SORTS> = (typeof SORTS)[K][number]["value"];

/** The sort named in the URL when the list offers it, else `fallback`. */
export function readSort<K extends keyof typeof SORTS>(
  list: K,
  value: string | null | undefined,
  fallback: SortOf<K>,
): SortOf<K> {
  return (SORTS[list].find((o) => o.value === value)?.value as SortOf<K> | undefined) ?? fallback;
}

/** Search text from the URL: trimmed and capped. */
export const readQuery = (value: string | null | undefined) => (value ?? "").trim().slice(0, 100);

/** Page numbers to show: the first, the last and those around `page`; null is a gap. */
export function pageWindow(page: number, pages: number): (number | null)[] {
  const out: (number | null)[] = [];
  for (let p = 1; p <= pages; p++) {
    if (p === 1 || p === pages || Math.abs(p - page) <= 1) out.push(p);
    // A gap that would hide a single page shows that page instead.
    else if ((p === 2 && page === 4) || (p === pages - 1 && page === pages - 3)) out.push(p);
    else if (out[out.length - 1] !== null) out.push(null);
  }
  return out;
}

export type SortValue = string | number | bigint | Date | null;

/** Ascending order with blanks last in either direction (`dir` -1 is descending). */
export function compareValues(a: SortValue, b: SortValue, dir: 1 | -1 = 1): number {
  if (a === null || b === null) return a === b ? 0 : a === null ? 1 : -1;
  if (typeof a === "string" && typeof b === "string")
    return dir * a.localeCompare(b, "en", { numeric: true, sensitivity: "base" });
  return a < b ? -dir : a > b ? dir : 0;
}

/** The words a rendered cell shows, for searching it. */
export function textOf(node: React.ReactNode): string {
  if (node === null || node === undefined || typeof node === "boolean") return "";
  if (typeof node === "string" || typeof node === "number" || typeof node === "bigint")
    return String(node);
  if (Array.isArray(node)) return node.map(textOf).join("");
  if (!React.isValidElement(node)) return "";
  const p = node.props as { children?: React.ReactNode; phone?: unknown };
  return textOf(p.children) || (typeof p.phone === "string" ? p.phone : "");
}
