import * as React from "react";
import { cn } from "@/lib/cn";
import { textOf, type SortValue } from "@/lib/table";
import { TableView, type TablePaging } from "./table-view";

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
  /** Offer this column under "Sort by" (money as cents, dates as Date). Not for `paging` lists. */
  sort?: (row: T) => SortValue;
  /** A person's name: shows their initials in a coloured circle beside the cell. */
  avatar?: (row: T) => string;
}

const AVATAR_TONES = [
  "bg-primary-50 text-primary-700",
  "bg-accent-100 text-accent-800",
  "bg-success-50 text-success",
  "bg-warning-50 text-warning",
  "bg-primary-100 text-primary-800",
];

function Avatar({ name }: { name: string }) {
  const initials = name
    .split(/\s+/)
    .filter(Boolean)
    .map((w) => w[0])
    .slice(0, 2)
    .join("")
    .toUpperCase();
  // By name, so a person keeps the same colour on every page.
  const tone = [...name].reduce((n, c) => n + c.charCodeAt(0), 0) % AVATAR_TONES.length;
  return (
    <span
      aria-hidden
      // Drawn by CSS, so the initials are not copied or searched as part of the name.
      data-initials={initials}
      className={cn(
        "flex size-8 shrink-0 items-center justify-center rounded-full text-xs font-semibold before:content-[attr(data-initials)]",
        AVATAR_TONES[tone],
      )}
    />
  );
}

/** Cells travel to TableView as arrays, where React wants a key on every element. */
function keyed(cell: React.ReactNode, key: string) {
  return React.isValidElement(cell) ? <React.Fragment key={key}>{cell}</React.Fragment> : cell;
}

/**
 * The portal's table: a card with a title, search, "Sort by", ruled rows numbered
 * from 1, "Showing … entries" and page numbers, 20 rows a page (NFR-2.4). Under
 * 600 px the rows become stacked cards (NFR-4.1).
 *
 * - `kind="list"` (default): all of the above. Searches, sorts and pages in the
 *   browser, unless `paging` says the database did it.
 * - `kind="summary"`: totals in a fixed order; title and rows only.
 * - `kind="embedded"`: a summary without the card, for inside another card.
 */
export function StackTable<T>({
  columns,
  rows,
  rowKey,
  footer,
  emptyText = "Nothing here yet",
  caption,
  title,
  titleId,
  titleAs = "h2",
  kind = "list",
  paging,
}: {
  columns: StackColumn<T>[];
  rows: T[];
  rowKey: (row: T) => string;
  /** Totals row; keys match column keys. */
  footer?: Partial<Record<string, React.ReactNode>>;
  emptyText?: string;
  /** Names the table for screen readers, and is its title when `title` is not given. */
  caption: string;
  /** Section heading shown in the card header, instead of the caption as plain text. */
  title?: React.ReactNode;
  titleId?: string;
  titleAs?: "h2" | "h3";
  kind?: "list" | "summary" | "embedded";
  paging?: TablePaging;
}) {
  const Heading = titleAs;
  return (
    <TableView
      caption={caption}
      kind={kind}
      paging={paging}
      emptyText={emptyText}
      heading={
        title ? (
          <Heading id={titleId} className="text-base font-semibold">
            {title}
          </Heading>
        ) : (
          <p className="font-display font-semibold first-letter:uppercase">{caption}</p>
        )
      }
      columns={columns.map((c) => ({
        key: c.key,
        header: c.header,
        align: c.align,
        hideOnCard: c.hideOnCard,
        primary: c.primary,
        wrap: c.wrap,
        sortable: !!c.sort,
      }))}
      footer={footer && columns.map((c) => keyed(footer[c.key], c.key))}
      rows={rows.map((row) => {
        const cells = columns.map((c) => c.cell(row));
        return {
          key: rowKey(row),
          text: cells.map(textOf).join(" ").toLowerCase(),
          sort: columns.map((c) => c.sort?.(row) ?? null),
          cells: cells.map((cell, i) => {
            const name = columns[i]!.avatar?.(row);
            return name === undefined ? (
              keyed(cell, columns[i]!.key)
            ) : (
              <span key={columns[i]!.key} className="flex items-center gap-2.5">
                <Avatar name={name} />
                <span className="min-w-0">{cell}</span>
              </span>
            );
          }),
        };
      })}
    />
  );
}
