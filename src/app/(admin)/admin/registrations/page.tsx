import Link from "next/link";
import { ExportButton, Pager, PillTabs, StackTable, StatusTag } from "@/components/kit";
import { PageHeader } from "@/components/layout/page-header";
import { formatDateTime } from "@/lib/dates";
import { requireAdmin } from "@/server/auth/guards";
import {
  listRegistrations,
  REG_PAGE_SIZE,
  registrationCounts,
} from "@/server/services/registrations";

export const metadata = { title: "Registrations" };

const STATUSES = ["new", "approved", "rejected"] as const;
type Status = (typeof STATUSES)[number];

/** Registrations inbox (FR-12.1): new first, oldest at the top so none waits too long. */
export default async function RegistrationsPage({
  searchParams,
}: {
  searchParams: Promise<{ status?: string; page?: string }>;
}) {
  await requireAdmin();
  const sp = await searchParams;
  const status: Status = STATUSES.includes(sp.status as Status) ? (sp.status as Status) : "new";
  const page = Math.max(1, Number(sp.page) || 1);
  const [{ rows, total }, counts] = await Promise.all([
    listRegistrations(status, page),
    registrationCounts(),
  ]);
  const pages = Math.max(1, Math.ceil(total / REG_PAGE_SIZE));

  return (
    <>
      <PageHeader
        title="Registrations"
        description="Online registrations from the public forms. Approving one creates the student's account and emails their sign-in details."
        actions={<ExportButton table="registrations" query={{ status }} />}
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
        rows={rows}
        rowKey={(r) => r.id}
        emptyText={status === "new" ? "No new registrations." : `No ${status} registrations.`}
        columns={[
          {
            key: "name",
            header: "Name",
            primary: true,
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
      <Pager page={page} pages={pages} query={{ status }} />
    </>
  );
}
