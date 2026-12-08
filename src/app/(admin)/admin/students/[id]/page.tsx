import Link from "next/link";
import { notFound } from "next/navigation";
import { PageHeader } from "@/components/layout/page-header";
import { StackTable, StatusTag, WhatsAppLink } from "@/components/kit";
import { Card } from "@/components/ui/card";
import { groupWord, PLAN_LABELS } from "@/lib/courses";
import { formatDateTime, formatDay } from "@/lib/dates";
import { formatMoney, toCents } from "@/lib/money";
import { ID_TYPES, TIME_ZONES, WORK_STATUSES } from "@/lib/registration";
import { requireAdmin } from "@/server/auth/guards";
import { listBatches } from "@/server/services/batches";
import { studentProfile } from "@/server/services/students";
import { studentValues } from "../student-values";
import { MoveEnrolment, ProfileActions } from "./profile-actions";

export const metadata = { title: "Student" };

const UUID = /^[0-9a-f-]{36}$/i;

function Details({ rows }: { rows: [string, React.ReactNode][] }) {
  return (
    <dl className="grid gap-x-6 gap-y-3 text-sm tab:grid-cols-[12rem_1fr]">
      {rows.map(([k, v]) => (
        <div key={k} className="grid gap-0.5 tab:contents">
          <dt className="text-muted">{k}</dt>
          <dd className="font-medium break-words">{v || "—"}</dd>
        </div>
      ))}
    </dl>
  );
}

/** FR-4.3: one student's details, enrolments, instalments and payments. FR-4.7: several enrolments. */
export default async function StudentProfilePage({ params }: { params: Promise<{ id: string }> }) {
  await requireAdmin();
  const { id } = await params;
  if (!UUID.test(id)) notFound();
  const s = await studentProfile(id);
  if (!s) notFound();

  const courseIds = [...new Set(s.enrolments.map((e) => e.batch.courseId))];
  const batchesByCourse = new Map(
    await Promise.all(courseIds.map(async (c) => [c, await listBatches(c)] as const)),
  );
  const mock = s.enrolments.some((e) => e.batch.course.type === "mock_interview");
  const idType = ID_TYPES.find((t) => t.value === s.idType)?.label;

  return (
    <>
      <PageHeader
        title={s.fullName}
        description={s.user.active ? "Active student" : "Deactivated: cannot sign in"}
        actions={
          <ProfileActions
            studentId={s.id}
            values={studentValues(s)}
            mock={mock}
            active={s.user.active}
          />
        }
      />

      <div className="grid gap-5 lg:grid-cols-2">
        <Card>
          <h2 className="mb-4 font-semibold">Details</h2>
          <Details
            rows={[
              [
                "Email",
                <a key="e" href={`mailto:${s.email}`} className="hover:underline">
                  {s.email}
                </a>,
              ],
              ["WhatsApp", <WhatsAppLink key="w" phone={s.whatsapp} />],
              ["Location", [s.city, s.country].filter(Boolean).join(", ")],
              ["Working / studying", WORK_STATUSES.find((w) => w.value === s.workStatus)?.label],
              ["Job title", s.jobTitle],
              ["Company", s.company],
              ["Highest qualification", s.highestQualification],
              ["Heard about ACL from", s.heardFrom],
              ["ID", idType ? `${idType}: ${s.idNumber ?? ""}` : s.idNumber],
              ...(mock
                ? ([
                    ["Target role", s.targetRole],
                    ["Experience", s.experienceYears == null ? null : `${s.experienceYears} years`],
                    [
                      "Time zone",
                      TIME_ZONES.find((t) => t.value === s.timezone)?.label ?? s.timezone,
                    ],
                  ] as [string, React.ReactNode][])
                : []),
            ]}
          />
        </Card>
        <Card>
          <h2 className="mb-4 font-semibold">Account</h2>
          <Details
            rows={[
              ["Status", <StatusTag key="s">{s.user.active ? "Active" : "Inactive"}</StatusTag>],
              ["Password", s.user.passwordHash ? "Set" : "Not set yet (sign-in link sent)"],
              ["Last sign-in", s.user.lastLoginAt ? formatDateTime(s.user.lastLoginAt) : "Never"],
              ["Student since", formatDay(s.createdAt)],
              [
                "Registrations",
                s.registrations.length
                  ? s.registrations.map((r) => (
                      <Link
                        key={r.id}
                        href={`/admin/registrations/${r.id}`}
                        className="mr-2 text-primary hover:underline"
                      >
                        {formatDay(r.createdAt)}
                      </Link>
                    ))
                  : "Added by ACL",
              ],
            ]}
          />
        </Card>
      </div>

      <h2 className="mt-8 mb-3 text-lg font-semibold">Enrolments</h2>
      {s.enrolments.length === 0 && <p className="text-sm text-muted">No enrolments.</p>}
      <div className="grid gap-5">
        {s.enrolments.map((e) => {
          const { course } = e.batch;
          const word = groupWord(course.grouping);
          const m = e.money;
          const others = (batchesByCourse.get(course.id) ?? [])
            .filter((b) => b.id !== e.batchId)
            .map((b) => ({ value: b.id, label: b.code }));
          return (
            <Card key={e.id}>
              <div className="mb-4 flex flex-wrap items-start justify-between gap-3">
                <div>
                  <Link
                    href={`/admin/courses/${course.id}/${e.batchId}`}
                    className="font-semibold text-primary hover:underline"
                  >
                    {course.name} · {e.batch.code}
                  </Link>
                  <p className="text-sm text-muted">
                    {e.mockPackage
                      ? `${e.mockPackage} mock${e.mockPackage === 1 ? "" : "s"}`
                      : PLAN_LABELS[e.plan]}
                    {e.status === "withdrawn" && " · Withdrawn"}
                  </p>
                </div>
                <MoveEnrolment
                  enrolmentId={e.id}
                  current={e.batch.code}
                  options={others}
                  word={word}
                />
              </div>
              <dl className="mb-4 grid grid-cols-2 gap-3 text-sm tab:grid-cols-4">
                {(
                  [
                    ["Fee", formatMoney(e.fee, e.currency)],
                    [
                      "Discount",
                      m.discounted
                        ? `${formatMoney(e.discountAmount, e.currency)}${e.discountNote ? ` (${e.discountNote})` : ""}`
                        : "None",
                    ],
                    ["Paid", formatMoney(m.paid, e.currency)],
                    ["Balance", formatMoney(m.balance, e.currency)],
                  ] as const
                ).map(([k, v]) => (
                  <div key={k} className="rounded-xl bg-page px-3 py-2">
                    <dt className="text-xs text-muted">{k}</dt>
                    <dd
                      className={
                        k === "Balance" && toCents(m.balance) > 0n
                          ? "font-semibold text-danger"
                          : "font-semibold"
                      }
                    >
                      {v}
                    </dd>
                  </div>
                ))}
              </dl>
              <h3 className="mb-2 text-sm font-semibold">Instalments</h3>
              <StackTable
                caption="Instalments"
                rows={m.instalments}
                rowKey={(i) => String(i.number)}
                columns={[
                  { key: "label", header: "Instalment", primary: true, cell: (i) => i.label },
                  {
                    key: "amount",
                    header: "Amount",
                    align: "right",
                    cell: (i) => formatMoney(i.amount, e.currency),
                  },
                  {
                    key: "paid",
                    header: "Paid",
                    align: "right",
                    cell: (i) => formatMoney(i.paid, e.currency),
                  },
                  {
                    key: "due",
                    header: "Due",
                    cell: (i) => (i.dueDate ? formatDay(i.dueDate) : "Not set"),
                  },
                  {
                    key: "status",
                    header: "Status",
                    cell: (i) => <StatusTag>{i.status}</StatusTag>,
                  },
                ]}
              />
              <h3 className="mt-5 mb-2 text-sm font-semibold">Payments</h3>
              <StackTable
                caption="Payments"
                rows={e.payments}
                rowKey={(p) => p.id}
                emptyText="No payments recorded yet."
                columns={[
                  {
                    key: "date",
                    header: "Paid on",
                    primary: true,
                    cell: (p) => formatDay(p.paidOn),
                  },
                  {
                    key: "amount",
                    header: "Amount",
                    align: "right",
                    cell: (p) => formatMoney(p.amount, p.currency),
                  },
                  {
                    key: "applied",
                    header: `Counts as (${e.currency})`,
                    align: "right",
                    cell: (p) => formatMoney(p.appliedAmount, e.currency),
                  },
                  { key: "method", header: "Method", cell: (p) => p.method ?? "—" },
                  { key: "receipt", header: "Receipt no.", cell: (p) => p.receiptNo ?? "—" },
                  {
                    key: "status",
                    header: "Status",
                    cell: (p) => (
                      <StatusTag>{p.status.charAt(0).toUpperCase() + p.status.slice(1)}</StatusTag>
                    ),
                  },
                ]}
              />
            </Card>
          );
        })}
      </div>
    </>
  );
}
