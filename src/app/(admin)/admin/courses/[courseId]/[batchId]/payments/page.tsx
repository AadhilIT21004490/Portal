import Link from "next/link";
import { ExportButton, KpiCard, Pager, StackTable, StatusTag } from "@/components/kit";
import { PageHeader } from "@/components/layout/page-header";
import { formatDay } from "@/lib/dates";
import { formatMoney, toCents } from "@/lib/money";
import { requireAdmin } from "@/server/auth/guards";
import {
  batchMoney,
  listPayments,
  PAYMENT_PAGE_SIZE,
  sumBatchMoney,
} from "@/server/services/payments";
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
  searchParams: Promise<{ page?: string }>;
}) {
  await requireAdmin();
  const { courseId, batchId } = await params;
  const page = Math.max(1, Number((await searchParams).page) || 1);
  const batch = await loadBatch(courseId, batchId);
  const { course } = batch;
  const cur = course.currency;
  const [money, students, pending, all, rates] = await Promise.all([
    batchMoney({ batchId }),
    batchStudents(batchId),
    listPayments({ batchId, status: "pending" }),
    listPayments({ batchId, page }),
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
          <h2 id="pending-h" className="mb-3 text-lg font-semibold">
            Awaiting check
          </h2>
          <PaymentsTable rows={pending.rows} rates={rates} emptyText="" showCourse={false} />
        </section>
      )}

      <section className="mb-8" aria-labelledby="by-student-h">
        <h2 id="by-student-h" className="mb-3 text-lg font-semibold">
          By {people}
        </h2>
        <StackTable
          caption={`Balances by ${people}`}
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
        <h2 id="all-h" className="mb-3 text-lg font-semibold">
          All payments
        </h2>
        <PaymentsTable
          rows={all.rows}
          rates={rates}
          emptyText="No payments yet."
          showCourse={false}
        />
        <Pager page={page} pages={Math.max(1, Math.ceil(all.total / PAYMENT_PAGE_SIZE))} />
      </section>
    </>
  );
}
