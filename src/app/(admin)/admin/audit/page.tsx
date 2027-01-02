import { PageHeader } from "@/components/layout/page-header";
import { ExportButton, StackTable, StatusTag, type StatusTone } from "@/components/kit";
import { Button } from "@/components/ui/button";
import { formatDateTime } from "@/lib/dates";
import { readQuery, readSort, SORTS, TABLE_PAGE_SIZE } from "@/lib/table";
import { requireAdmin } from "@/server/auth/guards";
import { prisma } from "@/server/db";
import { auditWhere } from "@/server/services/audit-list";

export const metadata = { title: "Audit log" };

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
  searchParams: Promise<{ page?: string; entity?: string; q?: string; sort?: string }>;
}) {
  await requireAdmin();
  const sp = await searchParams;
  const page = Math.max(1, Number.parseInt(sp.page ?? "1", 10) || 1);
  const entity = sp.entity && ENTITIES.includes(sp.entity) ? sp.entity : undefined;
  const q = readQuery(sp.q);
  const sort = readSort("audit", sp.sort, "newest");
  const where = auditWhere(entity, q);
  const [rows, total] = await Promise.all([
    prisma.auditLog.findMany({
      where,
      orderBy: [{ createdAt: sort === "oldest" ? "asc" : "desc" }, { id: "asc" }],
      skip: (page - 1) * TABLE_PAGE_SIZE,
      take: TABLE_PAGE_SIZE,
      include: { actor: { select: { name: true, email: true } } },
    }),
    prisma.auditLog.count({ where }),
  ]);

  return (
    <>
      <PageHeader
        title="Audit log"
        description={`${total.toLocaleString("en-US")} entries${q || entity ? " found" : ""}. Kept for at least 2 years.`}
        actions={<ExportButton table="audit" query={{ entity, q, sort }} />}
      />
      <form
        className="mb-4 flex flex-wrap items-end gap-2"
        method="get"
        aria-label="Filter the audit log"
      >
        {q && <input type="hidden" name="q" value={q} />}
        <input type="hidden" name="sort" value={sort} />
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

      <StackTable
        caption="Audit log entries"
        rows={rows}
        rowKey={(r) => r.id}
        emptyText="No entries."
        paging={{ page, total, q, sort, sorts: SORTS.audit, query: { entity } }}
        columns={[
          { key: "when", header: "When", primary: true, cell: (r) => formatDateTime(r.createdAt) },
          {
            key: "action",
            header: "Action",
            cell: (r) => (
              <StatusTag tone={ACTION_TONES[r.action] ?? "neutral"}>
                {r.action.replace(/_/g, " ")}
              </StatusTag>
            ),
          },
          { key: "record", header: "Record", cell: (r) => r.entity },
          { key: "by", header: "By", cell: (r) => r.actor?.name ?? "System" },
          { key: "ip", header: "IP address", cell: (r) => r.ip ?? "—" },
          {
            key: "changes",
            header: "Changes",
            cell: (r) =>
              r.before === null && r.after === null ? (
                "—"
              ) : (
                <details className="max-w-md text-left">
                  <summary className="w-fit cursor-pointer font-medium text-primary">Show</summary>
                  <div className="mt-2 grid gap-2">
                    <JsonBlock label="Before" value={r.before} />
                    <JsonBlock label="After" value={r.after} />
                    {r.entityId && (
                      <p className="text-xs break-all text-muted">Record id: {r.entityId}</p>
                    )}
                  </div>
                </details>
              ),
          },
        ]}
      />
    </>
  );
}
