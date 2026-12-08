import Link from "next/link";

/** Previous / next links for lists over 50 rows (NFR-2.4). Keeps the other query values. */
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
  const href = (p: number) => {
    const q = new URLSearchParams();
    for (const [k, v] of Object.entries(query)) if (v) q.set(k, v);
    q.set("page", String(p));
    return `?${q.toString()}`;
  };
  const cls = "rounded-lg border border-line bg-white px-3 py-1.5 hover:bg-page";
  return (
    <nav aria-label="Pages" className="mt-4 flex items-center justify-center gap-2 text-sm">
      {page > 1 && (
        <Link href={href(page - 1)} className={cls}>
          Previous
        </Link>
      )}
      <span className="px-3 py-1.5 text-muted">
        Page {page} of {pages}
      </span>
      {page < pages && (
        <Link href={href(page + 1)} className={cls}>
          Next
        </Link>
      )}
    </nav>
  );
}
