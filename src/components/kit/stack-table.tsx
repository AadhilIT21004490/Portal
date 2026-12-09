import * as React from "react";
import { cn } from "@/lib/cn";

export interface StackColumn<T> {
  key: string;
  header: string;
  cell: (row: T) => React.ReactNode;
  align?: "left" | "right";
  /** Hide this column in the phone card view. */
  hideOnCard?: boolean;
  /** Use this column as the card title on phones. */
  primary?: boolean;
  /** Long text (descriptions, reasons, course names): keep the column at least 12rem wide. */
  wrap?: boolean;
}

/**
 * Table that becomes stacked cards under 600 px (NFR-4.1).
 * Both layouts are in the HTML and CSS picks one, so it works without JavaScript.
 * Pagination for lists over 50 rows (NFR-2.4) is added by the caller.
 */
export function StackTable<T>({
  columns,
  rows,
  rowKey,
  footer,
  emptyText = "Nothing here yet",
  caption,
}: {
  columns: StackColumn<T>[];
  rows: T[];
  rowKey: (row: T) => string;
  /** Totals row; keys match column keys. */
  footer?: Partial<Record<string, React.ReactNode>>;
  emptyText?: string;
  caption?: string;
}) {
  if (rows.length === 0) {
    return (
      <div className="rounded-2xl border border-dashed border-line bg-white px-4 py-10 text-center text-sm text-muted">
        {emptyText}
      </div>
    );
  }
  const primary = columns.find((c) => c.primary) ?? columns[0];
  const align = (c: StackColumn<T>) =>
    c.align === "right" ? "text-right tabular-nums" : "text-left";

  return (
    <>
      {/* Focusable so keyboard users can scroll a wide table sideways (WCAG 2.1.1). */}
      <div
        className="hidden overflow-x-auto rounded-2xl border border-line bg-white tab:block"
        tabIndex={0}
        role="region"
        aria-label={caption ?? "Table"}
      >
        <table className="w-full text-sm">
          {caption && <caption className="sr-only">{caption}</caption>}
          <thead className="bg-primary-50 text-xs text-primary-800 uppercase">
            <tr>
              {columns.map((c) => (
                <th
                  key={c.key}
                  scope="col"
                  className={cn("px-4 py-3 font-semibold whitespace-nowrap", align(c))}
                >
                  {c.header}
                </th>
              ))}
            </tr>
          </thead>
          <tbody className="divide-y divide-line">
            {rows.map((row) => (
              <tr key={rowKey(row)} className="hover:bg-page/60">
                {columns.map((c) => (
                  <td
                    key={c.key}
                    className={cn(
                      "px-4 py-3 align-middle",
                      c.align === "right" ? "whitespace-nowrap" : c.wrap && "min-w-48",
                      align(c),
                    )}
                  >
                    {c.cell(row)}
                  </td>
                ))}
              </tr>
            ))}
          </tbody>
          {footer && (
            <tfoot className="border-t-2 border-line bg-page/60 font-semibold">
              <tr>
                {columns.map((c) => (
                  <td key={c.key} className={cn("px-4 py-3", align(c))}>
                    {footer[c.key]}
                  </td>
                ))}
              </tr>
            </tfoot>
          )}
        </table>
      </div>

      <ul className="grid gap-3 tab:hidden" aria-label={caption}>
        {rows.map((row) => (
          <li key={rowKey(row)} className="rounded-2xl border border-line bg-white p-4">
            {primary && <div className="mb-2 font-semibold">{primary.cell(row)}</div>}
            <dl className="grid gap-1.5 text-sm">
              {columns
                .filter((c) => c !== primary && !c.hideOnCard)
                .map((c) => (
                  <div key={c.key} className="flex items-center justify-between gap-3">
                    <dt className="text-muted">{c.header}</dt>
                    <dd className={cn("text-right", c.align === "right" && "tabular-nums")}>
                      {c.cell(row)}
                    </dd>
                  </div>
                ))}
            </dl>
          </li>
        ))}
        {footer && (
          <li className="rounded-2xl border-2 border-primary-100 bg-primary-50 p-4">
            <p className="mb-2 font-semibold">Totals</p>
            <dl className="grid gap-1.5 text-sm">
              {columns
                .filter((c) => footer[c.key] !== undefined && c !== primary)
                .map((c) => (
                  <div key={c.key} className="flex justify-between gap-3">
                    <dt className="text-muted">{c.header}</dt>
                    <dd className="font-semibold tabular-nums">{footer[c.key]}</dd>
                  </div>
                ))}
            </dl>
          </li>
        )}
      </ul>
    </>
  );
}
