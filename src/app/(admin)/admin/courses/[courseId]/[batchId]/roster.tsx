import Link from "next/link";
import { PageHeader } from "@/components/layout/page-header";
import {
  StackTable,
  StatusTag,
  statusTone,
  WhatsAppLink,
  type StackColumn,
} from "@/components/kit";
import { formatAmount, toCents } from "@/lib/money";
import { paymentSlots } from "@/server/payments-math";
import { paymentReminderText } from "@/server/reminder-text";
import { batchStudents, type BatchStudentRow } from "@/server/services/students";
import { mocksOfEnrolments } from "@/server/services/mocks";
import { formatDate } from "@/lib/dates";
import { MOCK_STATUS_LABEL } from "@/lib/mocks";
import type { getBatch } from "@/server/services/batches";
import { RosterToolbar, type RosterCourseInfo } from "./roster-toolbar";

type LoadedBatch = NonNullable<Awaited<ReturnType<typeof getBatch>>>;

function reminderText(r: BatchStudentRow, course: string, batch: string) {
  return paymentReminderText({ ...r, course, batch });
}

/**
 * FR-4.1 (batches) and FR-10.2 (sessions): everyone enrolled, with fees,
 * payments per instalment and a totals row. Totals are in the course currency.
 */
export async function Roster({ batch }: { batch: LoadedBatch }) {
  const { course } = batch;
  const mock = course.type === "mock_interview";
  const { rows, totals } = await batchStudents(batch.id);
  const mocks = mock ? await mocksOfEnrolments(rows.map((r) => r.enrolmentId)) : null;
  const cur = course.currency;
  const people = mock ? "candidates" : "students";
  const base = `/admin/courses/${course.id}/${batch.id}`;

  const info: RosterCourseInfo = {
    courseId: course.id,
    batchId: batch.id,
    batchCode: batch.code,
    mock,
    currency: cur,
    fee: (batch.fee ?? course.defaultFee).toString(),
    defaultPlan: batch.defaultPlan ?? course.defaultPlan,
    plansAllowed: course.plansAllowed,
    mockPrices: (course.mockPrices ?? {}) as Record<string, string>,
  };

  const instalmentCols: StackColumn<BatchStudentRow>[] = mock
    ? [
        {
          key: "package",
          header: "Package",
          cell: (r) =>
            r.mockPackage ? `${r.mockPackage} mock${r.mockPackage === 1 ? "" : "s"}` : "—",
        },
        // FR-10.2: Mock 1/2/3 dates with the report status (or mock status before a report is due).
        ...[1, 2, 3].map((n) => ({
          key: `m${n}`,
          header: `Mock ${n}`,
          cell: (r: BatchStudentRow) => {
            if ((r.mockPackage ?? 0) < n) return <span className="text-muted">—</span>;
            const m = mocks?.get(r.enrolmentId)?.find((x) => x.number === n);
            if (!m) return <span className="text-muted">Not booked</span>;
            const tag = m.reportStatus
              ? `Report ${m.reportStatus.toLowerCase()}`
              : MOCK_STATUS_LABEL[m.status];
            return (
              <span className="inline-flex flex-col gap-1 tab:items-start">
                <span>{m.startsAt ? formatDate(m.startsAt) : "Date not set"}</span>
                <StatusTag tone={statusTone(m.reportStatus ?? MOCK_STATUS_LABEL[m.status])}>
                  {tag}
                </StatusTag>
              </span>
            );
          },
        })),
      ]
    : [1, 2, 3].map((n) => ({
        key: `i${n}`,
        header: n === 1 ? "1st payment" : n === 2 ? "2nd payment" : "Final payment",
        align: "right" as const,
        cell: (r: BatchStudentRow) => {
          const i = paymentSlots(r.instalments)[n - 1];
          if (!i) return <span className="text-muted">—</span>;
          return (
            <span className="inline-flex flex-col items-end gap-1">
              <span>{formatAmount(i.amount)}</span>
              <StatusTag>{i.status}</StatusTag>
            </span>
          );
        },
      }));

  const columns: StackColumn<BatchStudentRow>[] = [
    {
      key: "name",
      header: "Name",
      primary: true,
      wrap: true,
      cell: (r) => (
        <span className="inline-flex items-center gap-2">
          <Link
            href={`/admin/students/${r.studentId}`}
            className="font-medium text-primary hover:underline"
          >
            {r.name}
          </Link>
          {!r.active && <StatusTag>Inactive</StatusTag>}
          {r.pendingCount > 0 && (
            <Link href={`${base}/payments`} className="no-underline">
              <StatusTag tone="warning">{`Upload to check${r.pendingCount > 1 ? ` (${r.pendingCount})` : ""}`}</StatusTag>
            </Link>
          )}
        </span>
      ),
    },
    { key: "location", header: "Location", cell: (r) => r.location || "—" },
    {
      key: "work",
      header: "Working / studying",
      cell: (r) => r.workStatus || "—",
      hideOnCard: true,
    },
    {
      key: "email",
      header: "Email",
      cell: (r) => (
        <a
          href={`mailto:${r.email}`}
          title={r.email}
          className="block max-w-[14rem] truncate hover:underline"
        >
          {r.email}
        </a>
      ),
    },
    {
      key: "whatsapp",
      header: "WhatsApp",
      cell: (r) => (
        <WhatsAppLink phone={r.whatsapp} message={reminderText(r, course.name, batch.code)} />
      ),
    },
    {
      key: "fee",
      header: `Total fee (${cur})`,
      align: "right",
      cell: (r) => (
        <span title={r.discounted ? "After discount" : undefined}>
          {formatAmount(r.net)}
          {r.discounted && <span className="ml-1 text-xs text-accent-800">disc.</span>}
        </span>
      ),
    },
    { key: "paid", header: `Paid (${cur})`, align: "right", cell: (r) => formatAmount(r.paid) },
    {
      key: "balance",
      header: `Balance (${cur})`,
      align: "right",
      cell: (r) => (
        <span className={toCents(r.balance) > 0n ? "font-semibold text-danger" : "text-success"}>
          {formatAmount(r.balance)}
        </span>
      ),
    },
    ...instalmentCols,
  ];

  const [p1, p2, p3] = totals.bySlot;
  return (
    <>
      <PageHeader
        title={mock ? "Candidate details" : "Student details"}
        description={`${rows.length} ${rows.length === 1 ? people.slice(0, -1) : people} · totals in ${cur}`}
        actions={<RosterToolbar info={info} hasRows={rows.length > 0} />}
      />
      <StackTable
        caption={`${people} in ${batch.code}`}
        columns={columns}
        rows={rows}
        rowKey={(r) => r.enrolmentId}
        emptyText={`No ${people} yet. Approve a registration or add one here.`}
        footer={
          rows.length
            ? {
                name: "Totals",
                fee: formatAmount(totals.net),
                paid: formatAmount(totals.paid),
                balance: formatAmount(totals.balance),
                ...(mock
                  ? {}
                  : {
                      i1: `${formatAmount(p1!)} paid`,
                      i2: `${formatAmount(p2!)} paid`,
                      i3: `${formatAmount(p3!)} paid`,
                    }),
              }
            : undefined
        }
      />
    </>
  );
}
