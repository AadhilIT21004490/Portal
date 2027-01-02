import Link from "next/link";
import { cn } from "@/lib/cn";
import { pageWindow } from "@/lib/table";

/**
 * Prev, page numbers, Next (NFR-2.4). With `href` the pages are links, for lists
 * paged in the database; with `onPage` they are buttons, for lists already loaded.
 */
export function PageNumbers({
  page,
  pages,
  label = "Pages",
  href,
  onPage,
}: {
  page: number;
  pages: number;
  label?: string;
  href?: (page: number) => string;
  onPage?: (page: number) => void;
}) {
  if (pages <= 1) return null;
  const item = (to: number, text: string, opts: { current?: boolean; name?: string } = {}) => {
    const off = to < 1 || to > pages;
    const cls = cn(
      "flex h-8 min-w-8 items-center justify-center rounded-lg px-2 text-sm font-medium tabular-nums",
      opts.current ? "bg-primary text-white" : "text-primary hover:bg-primary-50",
      off && "pointer-events-none text-muted",
    );
    if (off)
      return (
        <span className={cls} aria-hidden>
          {text}
        </span>
      );
    const common = {
      className: cls,
      "aria-label": opts.name,
      "aria-current": opts.current ? ("page" as const) : undefined,
    };
    return href ? (
      <Link href={href(to)} {...common}>
        {text}
      </Link>
    ) : (
      <button type="button" onClick={() => onPage?.(to)} {...common}>
        {text}
      </button>
    );
  };
  return (
    <nav aria-label={label}>
      <ul className="flex flex-wrap items-center gap-1">
        <li>{item(page - 1, "Prev", { name: "Previous page" })}</li>
        {pageWindow(page, pages).map((p, i) => (
          <li key={p ?? `gap-${i}`}>
            {p === null ? (
              <span className="px-1 text-muted">…</span>
            ) : (
              item(p, String(p), { current: p === page, name: `Page ${p}` })
            )}
          </li>
        ))}
        <li>{item(page + 1, "Next", { name: "Next page" })}</li>
      </ul>
    </nav>
  );
}

/** "?a=1&page=2" from the current filters, leaving out empty ones. */
export function queryHref(query: Record<string, string | undefined>) {
  const q = new URLSearchParams();
  for (const [k, v] of Object.entries(query)) if (v) q.set(k, v);
  return `?${q.toString()}`;
}

/** Page links for a list that is not a table, such as notices. Keeps the other query values. */
export function Pager({
  page,
  pages,
  query = {},
}: {
  page: number;
  pages: number;
  query?: Record<string, string | undefined>;
}) {
  if (pages <= 1) return null;
  return (
    <div className="mt-4 flex justify-center">
      <PageNumbers
        page={page}
        pages={pages}
        href={(p) => queryHref({ ...query, page: String(p) })}
      />
    </div>
  );
}
