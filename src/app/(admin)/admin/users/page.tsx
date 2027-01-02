import { PageHeader } from "@/components/layout/page-header";
import {
  ExportButton,
  StackTable,
  StatusTag,
  WhatsAppLink,
  type StackColumn,
} from "@/components/kit";
import { formatDateTime } from "@/lib/dates";
import { requireAdmin } from "@/server/auth/guards";
import { isLocked } from "@/server/auth/lockout";
import { listAdmins } from "@/server/services/admin-users";
import { AddAdminButton, AdminRowActions, type AdminRowData } from "./admin-dialogs";

export const metadata = { title: "Admin users" };

type Row = AdminRowData & { lastLoginAt: Date | null };

/** Admin user management (FR-1.4, NFR-1.4). */
export default async function AdminUsersPage() {
  const { user } = await requireAdmin();
  const now = new Date();
  const rows: Row[] = (await listAdmins()).map((a) => ({
    id: a.id,
    name: a.name,
    email: a.email,
    phone: a.phone,
    active: a.active,
    invited: !a.passwordHash,
    locked: isLocked(a.lockedUntil, now),
    totp: !!a.totpEnabledAt,
    isSelf: a.id === user.id,
    lastLoginAt: a.lastLoginAt,
  }));

  const columns: StackColumn<Row>[] = [
    {
      key: "name",
      header: "Name",
      primary: true,
      avatar: (r) => r.name,
      sort: (r) => r.name,
      cell: (r) => (
        <span className="font-medium">
          {r.name}
          {r.isSelf && <span className="ml-1.5 text-xs font-normal text-muted">(you)</span>}
        </span>
      ),
    },
    { key: "email", header: "Email", cell: (r) => r.email },
    {
      key: "phone",
      header: "Phone",
      cell: (r) =>
        r.phone ? <WhatsAppLink phone={r.phone} /> : <span className="text-muted">–</span>,
    },
    {
      key: "status",
      header: "Status",
      cell: (r) => (
        <span className="flex flex-wrap justify-end gap-1 tab:justify-start">
          {!r.active ? (
            <StatusTag>Inactive</StatusTag>
          ) : r.invited ? (
            <StatusTag tone="warning">Invited</StatusTag>
          ) : (
            <StatusTag tone="success">Active</StatusTag>
          )}
          {r.locked && <StatusTag tone="danger">Locked</StatusTag>}
        </span>
      ),
    },
    {
      key: "2fa",
      header: "Two-factor",
      cell: (r) =>
        r.totp ? (
          <StatusTag tone="success">On</StatusTag>
        ) : (
          <StatusTag tone="neutral">Not set up</StatusTag>
        ),
    },
    {
      key: "last",
      header: "Last sign-in",
      sort: (r) => r.lastLoginAt,
      cell: (r) =>
        r.lastLoginAt ? formatDateTime(r.lastLoginAt) : <span className="text-muted">Never</span>,
    },
    { key: "actions", header: "", align: "right", cell: (r) => <AdminRowActions admin={r} /> },
  ];

  return (
    <>
      <PageHeader
        title="Admin users"
        description="Everyone here has full admin rights. Admins must use two-factor sign-in."
        actions={
          <>
            <ExportButton table="admins" />
            <AddAdminButton />
          </>
        }
      />
      <StackTable caption="Admin users" columns={columns} rows={rows} rowKey={(r) => r.id} />
    </>
  );
}
