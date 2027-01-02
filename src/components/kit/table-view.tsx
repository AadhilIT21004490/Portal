"use client";

import * as React from "react";
import Link from "next/link";
import * as Menu from "@radix-ui/react-dropdown-menu";
import { Check, ChevronDown, Search } from "lucide-react";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { cn } from "@/lib/cn";
import { compareValues, TABLE_PAGE_SIZE, type SortOption, type SortValue } from "@/lib/table";
import { PageNumbers, queryHref } from "./pager";

/** For lists searched, sorted and paged in the database: the state lives in the URL. */
export interface TablePaging {
  page: number;
  /** Rows matching the filters and search, across all pages. */
  total: number;
  q: string;
  sort: string;
  sorts: readonly SortOption[];
  /** The page's other filters, kept in every link. */
  query?: Record<string, string | undefined>;
}

interface Column {
  key: string;
  header: string;
  align?: "left" | "right";
  hideOnCard?: boolean;
  primary?: boolean;
  wrap?: boolean;
  sortable: boolean;
}

interface Row {
  key: string;
  cells: React.ReactNode[];
  text: string;
  sort: SortValue[];
}

/** Draws StackTable. Use StackTable: it turns rows and column functions into this plain data. */
export function TableView({
  caption,
  heading,
  kind,
  columns,
  rows,
  footer,
  emptyText,
  paging,
}: {
  caption: string;
  heading: React.ReactNode;
  kind: "list" | "summary" | "embedded";
  columns: Column[];
  rows: Row[];
  footer?: React.ReactNode[];
  emptyText: string;
  paging?: TablePaging;
}) {
  const list = kind === "list";
  const [search, setSearch] = React.useState("");
  const [sort, setSort] = React.useState("");
  const [localPage, setLocalPage] = React.useState(1);

  const sorts = paging ? paging.sorts : localSorts(columns, rows);
  const words = search.toLowerCase().split(/\s+/).filter(Boolean);
  let shown = rows;
  let total = rows.length;
  let page = 1;
  if (paging) {
    total = paging.total;
    page = paging.page;
  } else if (list) {
    shown = rows.filter((r) => words.every((w) => r.text.includes(w)));
    const [key, dir] = sort.split(":");
    const at = columns.findIndex((c) => c.key === key);
    if (at >= 0)
      shown = [...shown].sort((a, b) =>
        compareValues(a.sort[at]!, b.sort[at]!, dir === "desc" ? -1 : 1),
      );
    total = shown.length;
    page = Math.min(localPage, Math.max(1, Math.ceil(total / TABLE_PAGE_SIZE)));
    shown = shown.slice((page - 1) * TABLE_PAGE_SIZE, page * TABLE_PAGE_SIZE);
  }
  const pages = Math.max(1, Math.ceil(total / TABLE_PAGE_SIZE));
  const searching = paging ? paging.q !== "" : words.length > 0;
  // One row, or none, needs no tools; a search that found nothing still needs its box.
  const tools = list && (paging ? paging.total > 1 || searching : rows.length > 1);
  const from = (page - 1) * TABLE_PAGE_SIZE;
  const primary = Math.max(
    0,
    columns.findIndex((c) => c.primary),
  );
  // Totals are of every row, so they would mislead under a search result.
  const totals = searching ? undefined : footer;
  const kept = paging && { ...paging.query, q: paging.q || undefined, sort: paging.sort };

  const align = (c: Column) => (c.align === "right" ? "text-right tabular-nums" : "text-left");
  const edge = "border border-line px-4 py-3";

  const body = shown.length ? (
    <>
      {/* Focusable so keyboard users can scroll a wide table sideways (WCAG 2.1.1). */}
      <div
        className="hidden overflow-x-auto tab:block"
        tabIndex={0}
        role="region"
        aria-label={caption}
      >
        <table className="w-full border-collapse text-sm">
          <caption className="sr-only">{caption}</caption>
          <thead>
            <tr>
              {list && (
                <th
                  scope="col"
                  className={cn(edge, "w-px text-left font-semibold whitespace-nowrap")}
                >
                  S.No
                </th>
              )}
              {columns.map((c) => (
                <th
                  key={c.key}
                  scope="col"
                  className={cn(edge, "font-semibold whitespace-nowrap", align(c))}
                >
                  {c.header}
                </th>
              ))}
            </tr>
          </thead>
          <tbody>
            {shown.map((row, n) => (
              <tr key={row.key} className="hover:bg-page/60">
                {list && <td className={cn(edge, "text-muted tabular-nums")}>{from + n + 1}</td>}
                {columns.map((c, i) => (
                  <td
                    key={c.key}
                    className={cn(
                      edge,
                      "align-middle",
                      c.align === "right" || isDay(row.cells[i])
                        ? "whitespace-nowrap"
                        : c.wrap && "min-w-48",
                      align(c),
                    )}
                  >
                    {row.cells[i]}
                  </td>
                ))}
              </tr>
            ))}
          </tbody>
          {totals && (
            <tfoot className="bg-page/60 font-semibold">
              <tr>
                {list && <td className={edge} />}
                {columns.map((c, i) => (
                  <td
                    key={c.key}
                    className={cn(edge, align(c), c.align === "right" && "whitespace-nowrap")}
                  >
                    {totals[i]}
                  </td>
                ))}
              </tr>
            </tfoot>
          )}
        </table>
      </div>

      <ul className="grid grid-cols-1 gap-3 tab:hidden" aria-label={caption}>
        {shown.map((row) => (
          <li key={row.key} className="rounded-xl border border-line p-4">
            <div className="mb-2 font-semibold">{row.cells[primary]}</div>
            <dl className="grid grid-cols-1 gap-1.5 text-sm">
              {columns.map((c, i) =>
                i === primary || c.hideOnCard ? null : (
                  <div key={c.key} className="flex items-center justify-between gap-3">
                    <dt className="text-muted">{c.header}</dt>
                    <dd
                      className={cn(
                        "min-w-0 text-right wrap-break-word",
                        c.align === "right" && "tabular-nums",
                      )}
                    >
                      {row.cells[i]}
                    </dd>
                  </div>
                ),
              )}
            </dl>
          </li>
        ))}
        {totals && (
          <li className="rounded-xl border-2 border-primary-100 bg-primary-50 p-4">
            <p className="mb-2 font-semibold">Totals</p>
            <dl className="grid grid-cols-1 gap-1.5 text-sm">
              {columns.map((c, i) =>
                i === primary || totals[i] === undefined ? null : (
                  <div key={c.key} className="flex justify-between gap-3">
                    <dt className="text-muted">{c.header}</dt>
                    <dd className="font-semibold tabular-nums">{totals[i]}</dd>
                  </div>
                ),
              )}
            </dl>
          </li>
        )}
      </ul>
    </>
  ) : (
    <p className="px-4 py-8 text-center text-sm text-muted">
      {searching ? "Nothing matches your search." : emptyText}
    </p>
  );

  if (kind === "embedded") return body;

  return (
    <div className="rounded-2xl border border-line bg-white shadow-sm">
      <div className="flex flex-col gap-3 border-b border-line px-5 py-4 tab:flex-row tab:flex-wrap tab:items-center tab:justify-between">
        <div className="border-l-3 border-primary pl-3">{heading}</div>
        {tools && (
          <div className="flex items-center gap-2">
            {paging ? (
              <form method="get" role="search" className="flex-1 tab:w-56">
                {Object.entries({ ...paging.query, sort: paging.sort }).map(
                  ([k, v]) => v && <input key={k} type="hidden" name={k} value={v} />,
                )}
                {/* The key refills the box when the search changes through a link. */}
                <SearchBox key={paging.q} caption={caption} name="q" defaultValue={paging.q} />
              </form>
            ) : (
              <div role="search" className="flex-1 tab:w-56">
                <SearchBox
                  caption={caption}
                  value={search}
                  onChange={(e) => {
                    setSearch(e.target.value);
                    setLocalPage(1);
                  }}
                />
              </div>
            )}
            {sorts.length > 0 && (
              <SortMenu
                caption={caption}
                sorts={sorts}
                value={paging ? paging.sort : sort}
                href={kept ? (v) => queryHref({ ...kept, sort: v }) : undefined}
                onSort={(v) => {
                  setSort(v);
                  setLocalPage(1);
                }}
              />
            )}
          </div>
        )}
      </div>
      <div className="p-4 tab:p-5">{body}</div>
      {list && shown.length > 0 && (
        <div className="flex flex-wrap items-center justify-between gap-3 border-t border-line px-5 py-3">
          <p className="text-sm text-muted" aria-live="polite">
            {shown.length === total
              ? `Showing ${count(total)} ${total === 1 ? "entry" : "entries"}`
              : `Showing ${shown.length} of ${count(total)} entries`}
          </p>
          <PageNumbers
            page={page}
            pages={pages}
            label={`Pages: ${caption}`}
            href={kept ? (p) => queryHref({ ...kept, page: String(p) }) : undefined}
            onPage={setLocalPage}
          />
        </div>
      )}
    </div>
  );
}

const count = (n: number) => n.toLocaleString("en-US");

/** A plain "14 Dec 2026" cell, kept on one line. */
const isDay = (cell: React.ReactNode) =>
  typeof cell === "string" && /^\d{2} [A-Z][a-z]{2} \d{4}$/.test(cell);

function SearchBox({ caption, ...props }: { caption: string } & React.ComponentProps<"input">) {
  return (
    <div className="relative">
      <Search
        className="pointer-events-none absolute top-1/2 left-3 size-4 -translate-y-1/2 text-muted"
        aria-hidden
      />
      <Input
        type="search"
        aria-label={`Search: ${caption}`}
        placeholder="Search here"
        maxLength={100}
        className="h-9 pl-9"
        {...props}
      />
    </div>
  );
}

function SortMenu({
  caption,
  sorts,
  value,
  href,
  onSort,
}: {
  caption: string;
  sorts: readonly SortOption[];
  value: string;
  href?: (value: string) => string;
  onSort: (value: string) => void;
}) {
  const item =
    "flex w-full cursor-pointer items-center justify-between gap-4 rounded-lg px-3 py-2 outline-none data-highlighted:bg-primary-50";
  return (
    <Menu.Root>
      <Menu.Trigger asChild>
        <Button size="sm" className="h-9 shrink-0" aria-label={`Sort by: ${caption}`}>
          Sort by <ChevronDown />
        </Button>
      </Menu.Trigger>
      <Menu.Portal>
        <Menu.Content
          align="end"
          sideOffset={6}
          className="z-50 min-w-52 rounded-xl border border-line bg-white p-1 text-sm shadow-lg"
        >
          {sorts.map((o) => {
            const inner = (
              <>
                {o.label}
                {o.value === value && <Check className="size-4 text-primary" aria-label="Chosen" />}
              </>
            );
            return href ? (
              <Menu.Item key={o.value} asChild>
                <Link href={href(o.value)} className={item}>
                  {inner}
                </Link>
              </Menu.Item>
            ) : (
              <Menu.Item key={o.value} onSelect={() => onSort(o.value)} className={item}>
                {inner}
              </Menu.Item>
            );
          })}
        </Menu.Content>
      </Menu.Portal>
    </Menu.Root>
  );
}

/** Both directions of every sortable column, named for what the column holds. */
function localSorts(columns: Column[], rows: Row[]): SortOption[] {
  const out = columns.flatMap((c, i) => {
    if (!c.sortable) return [];
    const sample = rows.find((r) => r.sort[i] !== null)?.sort[i];
    if (sample === undefined) return [];
    const [up, down] =
      typeof sample === "string"
        ? ["A to Z", "Z to A"]
        : sample instanceof Date
          ? ["oldest first", "newest first"]
          : ["low to high", "high to low"];
    return [
      { value: `${c.key}:asc`, label: `${c.header} (${up})` },
      { value: `${c.key}:desc`, label: `${c.header} (${down})` },
    ];
  });
  return out.length ? [{ value: "", label: "Usual order" }, ...out] : [];
}
