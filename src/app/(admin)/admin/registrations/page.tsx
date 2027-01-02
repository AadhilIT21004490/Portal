import Link from "next/link";
import { ExportButton, PillTabs, StackTable, StatusTag } from "@/components/kit";
import { PageHeader } from "@/components/layout/page-header";
import { formatDateTime } from "@/lib/dates";
import { readQuery, readSort, SORTS } from "@/lib/table";
import { requireAdmin } from "@/server/auth/guards";
import { listRegistrations, registrationCounts } from "@/server/services/registrations";

export const metadata = { title: "Registrations" };

const STATUSES = ["new", "approved", "rejected"] as const;
type Status = (typeof STATUSES)[number];

/** Registrations inbox (FR-12.1): new first, oldest at the top so none waits too long. */
export default async function RegistrationsPage({
  searchParams,
}: {
  searchParams: Promise<{ status?: string; page?: string; q?: string; sort?: string }>;
}) {
  await requireAdmin();
  const sp = await searchParams;
  const status: Status = STATUSES.includes(sp.status as Status) ? (sp.status as Status) : "new";
  const page = Math.max(1, Number(sp.page) || 1);
  const q = readQuery(sp.q);
  const sort = readSort("registrations", sp.sort, status === "new" ? "oldest" : "newest");
  const [{ rows, total }, counts] = await Promise.all([
    listRegistrations(status, { page, q, sort }),
    registrationCounts(),
  ]);

  return (
    <>
      <PageHeader
        title="Registrations"
        description="Online registrations from the public forms. Approving one creates the student's account and emails their sign-in details."
        actions={<ExportButton table="registrations" query={{ status, q, sort }} />}
      />
      <PillTabs
        aria-label="Status"
        value={status}
        className="mb-4"
        items={STATUSES.map((s) => ({
          value: s,
          label: s === "new" ? "New" : s === "approved" ? "Approved" : "Rejected",
          count: counts[s],
          href: `/admin/registrations?status=${s}`,
        }))}
      />
      <StackTable
        caption="Registrations"
        paging={{ page, total, q, sort, sorts: SORTS.registrations, query: { status } }}
        rows={rows}
        rowKey={(r) => r.id}
        emptyText={status === "new" ? "No new registrations." : `No ${status} registrations.`}
        columns={[
          {
            key: "name",
            header: "Name",
            primary: true,
            avatar: (r) => r.fullName,
            cell: (r) => (
              <Link
                href={`/admin/registrations/${r.id}`}
                className="font-medium text-primary hover:underline"
              >
                {r.fullName}
              </Link>
            ),
          },
          {
            key: "course",
            header: "Course",
            wrap: true,
            cell: (r) => `${r.course.name} · ${r.batch.code}`,
          },
          { key: "email", header: "Email", cell: (r) => r.email },
          { key: "received", header: "Received", cell: (r) => formatDateTime(r.createdAt) },
          {
            key: "status",
            header: "Status",
            cell: (r) => (
              <StatusTag>
                {r.status === "new" ? "New" : r.status === "approved" ? "Approved" : "Rejected"}
              </StatusTag>
            ),
          },
        ]}
      />
    </>
  );
}
