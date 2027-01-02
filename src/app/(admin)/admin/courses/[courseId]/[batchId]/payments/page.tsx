import Link from "next/link";
import { ExportButton, KpiCard, StackTable, StatusTag } from "@/components/kit";
import { PageHeader } from "@/components/layout/page-header";
import { formatDay } from "@/lib/dates";
import { formatMoney, toCents } from "@/lib/money";
import { readQuery, readSort, SORTS } from "@/lib/table";
import { requireAdmin } from "@/server/auth/guards";
import { batchMoney, listPayments, sumBatchMoney } from "@/server/services/payments";
import { batchStudents } from "@/server/services/students";
import { RecordPaymentDialog } from "../../../../payments/payment-dialogs";
import { PaymentsTable } from "../../../../payments/payments-table";
import { enrolmentRef, ratesMap, todayInput } from "../../../../payments/refs";
import { loadBatch } from "../../../load";

export const metadata = { title: "Payments" };

/** Batch or session payments (FR-7.1 to FR-7.7, FR-10.6). */
export default async function BatchPaymentsPage({
  params,
  searchParams,
}: {
  params: Promise<{ courseId: string; batchId: string }>;
  searchParams: Promise<{ page?: string; q?: string; sort?: string }>;
}) {
  await requireAdmin();
  const { courseId, batchId } = await params;
  const sp = await searchParams;
  const page = Math.max(1, Number(sp.page) || 1);
  const q = readQuery(sp.q);
  const sort = readSort("money", sp.sort, "newest");
  const batch = await loadBatch(courseId, batchId);
  const { course } = batch;
  const cur = course.currency;
  const [money, students, pending, all, rates] = await Promise.all([
    batchMoney({ batchId }),
    batchStudents(batchId),
    // All of them: none waiting may be missed. The table pages them in the browser.
    listPayments({ batchId, status: "pending", pageSize: 1000 }),
    listPayments({ batchId, q, sort, page }),
    ratesMap(),
  ]);
  const t = sumBatchMoney(money);
  const today = todayInput();
  const people = course.type === "mock_interview" ? "candidate" : "student";

  return (
    <>
      <PageHeader
        title="Payments"
        description={`Amounts in ${cur}. Only confirmed payments count as paid; refunds are deducted.`}
        actions={<ExportButton table="batch-payments" query={{ batch: batch.id }} />}
      />
      <div className="mb-6 grid grid-cols-2 gap-3 tab:grid-cols-4">
        <KpiCard
          label="Total fee"
          value={formatMoney(t.net, cur)}
          hint={`${t.students} ${people}s`}
        />
        <KpiCard label="Paid" value={formatMoney(t.paid, cur)} tone="success" />
        <KpiCard
          label="Outstanding"
          value={formatMoney(t.outstanding, cur)}
          tone={toCents(t.outstanding) > 0n ? "danger" : "default"}
        />
        <KpiCard
          label="Awaiting check"
          value={pending.total}
          tone={pending.total ? "accent" : "default"}
          hint="Student uploads, not yet counted"
        />
      </div>

      {pending.total > 0 && (
        <section className="mb-8" aria-labelledby="pending-h">
          <PaymentsTable
            title="Awaiting check"
            titleId="pending-h"
            rows={pending.rows}
            rates={rates}
            emptyText=""
            showCourse={false}
          />
        </section>
      )}

      <section className="mb-8" aria-labelledby="by-student-h">
        <StackTable
          caption={`Balances by ${people}`}
          title={`By ${people}`}
          titleId="by-student-h"
          rows={students.rows}
          rowKey={(r) => r.enrolmentId}
          emptyText={`No ${people}s yet.`}
          footer={
            students.rows.length
              ? {
                  name: "Totals",
                  net: formatMoney(students.totals.net, cur),
                  paid: formatMoney(students.totals.paid, cur),
                  balance: formatMoney(students.totals.balance, cur),
                }
              : undefined
          }
          columns={[
            {
              key: "name",
              header: "Name",
              primary: true,
              avatar: (r) => r.name,
              sort: (r) => r.name,
              cell: (r) => (
                <Link
                  href={`/admin/students/${r.studentId}`}
                  className="font-medium text-primary hover:underline"
                >
                  {r.name}
                </Link>
              ),
            },
            { key: "net", header: "Fee", align: "right", cell: (r) => formatMoney(r.net, cur) },
            { key: "paid", header: "Paid", align: "right", cell: (r) => formatMoney(r.paid, cur) },
            {
              key: "balance",
              header: "Balance",
              sort: (r) => toCents(r.balance),
              align: "right",
              cell: (r) => (
                <span
                  className={toCents(r.balance) > 0n ? "font-semibold text-danger" : "text-success"}
                >
                  {formatMoney(r.balance, cur)}
                </span>
              ),
            },
            {
              key: "due",
              header: "Due by",
              sort: (r) => r.dueDate,
              cell: (r) => (
                <span className="inline-flex items-center gap-2">
                  {toCents(r.balance) > 0n && (
                    <span className="text-sm">{r.dueDate ? formatDay(r.dueDate) : "Not set"}</span>
                  )}
                  <StatusTag>{r.status}</StatusTag>
                </span>
              ),
            },
            {
              key: "record",
              header: "",
              align: "right",
              cell: (r) => (
                <RecordPaymentDialog
                  enrolment={enrolmentRef(
                    {
                      id: r.enrolmentId,
                      currency: r.currency,
                      instalments: [{ dueDate: r.dueDate }],
                    },
                    `${r.name} · ${course.code} ${batch.code}`,
                  )}
                  rates={rates}
                  today={today}
                />
              ),
            },
          ]}
        />
      </section>

      <section aria-labelledby="all-h">
        <PaymentsTable
          title="All payments"
          titleId="all-h"
          paging={{ page, total: all.total, q, sort, sorts: SORTS.money }}
          rows={all.rows}
          rates={rates}
          emptyText="No payments yet."
          showCourse={false}
        />
      </section>
    </>
  );
}
