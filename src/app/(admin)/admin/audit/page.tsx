import Link from "next/link";
import { ChevronLeft, ChevronRight } from "lucide-react";
import { PageHeader } from "@/components/layout/page-header";
import { ExportButton, StatusTag, type StatusTone } from "@/components/kit";
import { Button } from "@/components/ui/button";
import { formatDateTime } from "@/lib/dates";
import { requireAdmin } from "@/server/auth/guards";
import { prisma } from "@/server/db";

export const metadata = { title: "Audit log" };

const PAGE_SIZE = 50;
const ENTITIES = ["User", "Setting", "ExchangeRate", "File"];

const ACTION_TONES: Record<string, StatusTone> = {
  create: "success",
  update: "info",
  archive: "warning",
  restore: "info",
  sign_in: "success",
  sign_in_failed: "danger",
  account_locked: "danger",
  sign_in_blocked_locked: "danger",
};

function JsonBlock({ label, value }: { label: string; value: unknown }) {
  if (value === null || value === undefined) return null;
  return (
    <div className="min-w-0">
      <p className="mb-1 text-xs font-medium text-muted">{label}</p>
      <pre className="overflow-x-auto rounded-lg bg-page p-2 text-xs">
        {JSON.stringify(value, null, 2)}
      </pre>
    </div>
  );
}

/** Audit log of sign-ins and changes (FR-7.8, NFR-7.1). Read-only; the table is append-only. */
export default async function AuditPage({
  searchParams,
}: {
  searchParams: Promise<{ page?: string; entity?: string }>;
}) {
  await requireAdmin();
  const sp = await searchParams;
  const page = Math.max(1, Number.parseInt(sp.page ?? "1", 10) || 1);
  const entity = sp.entity && ENTITIES.includes(sp.entity) ? sp.entity : undefined;
  const where = entity ? { entity } : {};
  const [rows, total] = await Promise.all([
    prisma.auditLog.findMany({
      where,
      orderBy: { createdAt: "desc" },
      skip: (page - 1) * PAGE_SIZE,
      take: PAGE_SIZE,
      include: { actor: { select: { name: true, email: true } } },
    }),
    prisma.auditLog.count({ where }),
  ]);
  const pages = Math.max(1, Math.ceil(total / PAGE_SIZE));
  const href = (p: number) => `/admin/audit?page=${p}${entity ? `&entity=${entity}` : ""}`;

  return (
    <>
      <PageHeader
        title="Audit log"
        description={`${total.toLocaleString("en-US")} entries. Kept for at least 2 years.`}
        actions={<ExportButton table="audit" query={{ entity }} />}
      />
      <form className="mb-4 flex flex-wrap items-end gap-2" method="get">
        <label className="grid gap-1 text-sm">
          <span className="font-medium">Record type</span>
          <select
            name="entity"
            defaultValue={entity ?? ""}
            className="h-10 max-w-64 rounded-lg border border-line bg-white px-3 text-sm"
          >
            <option value="">All</option>
            {ENTITIES.map((e) => (
              <option key={e} value={e}>
                {e}
              </option>
            ))}
          </select>
        </label>
        <Button type="submit" variant="outline">
          Filter
        </Button>
      </form>

      {rows.length === 0 ? (
        <p className="rounded-2xl border border-dashed border-line bg-white px-4 py-10 text-center text-sm text-muted">
          No entries.
        </p>
      ) : (
        <ul className="divide-y divide-line overflow-hidden rounded-2xl border border-line bg-white">
          {rows.map((r) => {
            const hasDetail = r.before !== null || r.after !== null;
            const summary = (
              <div className="flex flex-wrap items-center gap-x-3 gap-y-1 text-sm">
                <span className="w-40 shrink-0 text-muted tabular-nums">
                  {formatDateTime(r.createdAt)}
                </span>
                <StatusTag tone={ACTION_TONES[r.action] ?? "neutral"}>
                  {r.action.replace(/_/g, " ")}
                </StatusTag>
                <span className="font-medium">{r.entity}</span>
                <span className="text-muted">by {r.actor ? r.actor.name : "system"}</span>
                {r.ip && <span className="text-xs text-muted">{r.ip}</span>}
              </div>
            );
            return (
              <li key={r.id} className="px-4 py-3">
                {hasDetail ? (
                  <details>
                    <summary className="cursor-pointer list-none">{summary}</summary>
                    <div className="mt-3 grid gap-3 tab:grid-cols-2">
                      <JsonBlock label="Before" value={r.before} />
                      <JsonBlock label="After" value={r.after} />
                    </div>
                    {r.entityId && (
                      <p className="mt-2 text-xs text-muted">Record id: {r.entityId}</p>
                    )}
                  </details>
                ) : (
                  summary
                )}
              </li>
            );
          })}
        </ul>
      )}

      {pages > 1 && (
        <nav className="mt-4 flex items-center justify-between text-sm" aria-label="Pages">
          {page > 1 ? (
            <Button asChild variant="outline" size="sm">
              <Link href={href(page - 1)}>
                <ChevronLeft /> Newer
              </Link>
            </Button>
          ) : (
            <span />
          )}
          <span className="text-muted">
            Page {page} of {pages}
          </span>
          {page < pages ? (
            <Button asChild variant="outline" size="sm">
              <Link href={href(page + 1)}>
                Older <ChevronRight />
              </Link>
            </Button>
          ) : (
            <span />
          )}
        </nav>
      )}
    </>
  );
}
