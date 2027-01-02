import Link from "next/link";
import { ExportButton, KpiCard, StackTable, WhatsAppLink } from "@/components/kit";
import { PageHeader } from "@/components/layout/page-header";
import { formatDay } from "@/lib/dates";
import { formatAmount, formatMoney } from "@/lib/money";
import { readQuery, readSort, SORTS } from "@/lib/table";
import { requireAdmin } from "@/server/auth/guards";
import { listRefunds, paymentYears } from "@/server/services/payments";

export const metadata = { title: "Refunds" };

/** FR-4.5: refunds with the student's details; deducted from paid totals and income. */
export default async function RefundsPage({
  searchParams,
}: {
  searchParams: Promise<{ year?: string; page?: string; q?: string; sort?: string }>;
}) {
  await requireAdmin();
  const sp = await searchParams;
  const years = await paymentYears();
  const year =
    sp.year === "all" ? undefined : years.includes(Number(sp.year)) ? Number(sp.year) : years[0];
  const page = Math.max(1, Number(sp.page) || 1);
  const q = readQuery(sp.q);
  const sort = readSort("money", sp.sort, "newest");
  const { rows, total, totalLkr } = await listRefunds({ year, q, sort, page });

  return (
    <>
      <PageHeader
        title="Refunds"
        description="Record a refund from the student's page. Each one is deducted from that student's paid total and from income."
        actions={<ExportButton table="refunds" query={{ year: year ?? "all", q, sort }} />}
      />
      <div className="mb-5 flex flex-wrap items-end gap-3">
        <form method="get" className="flex items-end gap-2" aria-label="Filter refunds">
          {q && <input type="hidden" name="q" value={q} />}
          <input type="hidden" name="sort" value={sort} />
          <label className="grid gap-1 text-xs text-muted">
            Year
            <select
              name="year"
              defaultValue={year ? String(year) : "all"}
              className="h-10 max-w-64 rounded-lg border border-line bg-white px-3 text-sm"
            >
              <option value="all">All years</option>
              {years.map((y) => (
                <option key={y}>{y}</option>
              ))}
            </select>
          </label>
          <button
            type="submit"
            className="h-10 rounded-lg border border-line bg-white px-4 text-sm font-medium"
          >
            Show
          </button>
        </form>
        <KpiCard
          className="min-w-48"
          label={`Refunded${year ? ` in ${year}` : ""} (LKR)`}
          value={formatAmount(totalLkr)}
          hint={`${total} refund${total === 1 ? "" : "s"}`}
        />
      </div>
      <StackTable
        caption="Refunds"
        paging={{
          page,
          total,
          q,
          sort,
          sorts: SORTS.money,
          query: { year: year ? String(year) : "all" },
        }}
        rows={rows}
        rowKey={(r) => r.id}
        emptyText="No refunds."
        columns={[
          {
            key: "student",
            header: "Student",
            primary: true,
            avatar: (r) => r.enrolment.student.fullName,
            cell: (r) => (
              <Link
                href={`/admin/students/${r.enrolment.student.id}`}
                className="font-medium text-primary hover:underline"
              >
                {r.enrolment.student.fullName}
              </Link>
            ),
          },
          {
            key: "contact",
            header: "Contact",
            cell: (r) => (
              <span className="inline-flex flex-col items-end gap-0.5 tab:items-start">
                <span title={r.enrolment.student.email} className="block max-w-[16rem] truncate">
                  {r.enrolment.student.email}
                </span>
                <WhatsAppLink phone={r.enrolment.student.whatsapp} />
              </span>
            ),
          },
          {
            key: "course",
            header: "Course",
            wrap: true,
            cell: (r) => `${r.enrolment.batch.course.name} · ${r.enrolment.batch.code}`,
          },
          { key: "date", header: "Refunded on", cell: (r) => formatDay(r.refundedOn) },
          {
            key: "amount",
            header: "Amount",
            align: "right",
            cell: (r) => formatMoney(r.amount, r.currency),
          },
          { key: "lkr", header: "LKR", align: "right", cell: (r) => formatAmount(r.amountLkr) },
          { key: "reason", header: "Reason", wrap: true, cell: (r) => r.reason },
          { key: "by", header: "Recorded by", hideOnCard: true, cell: (r) => r.recordedBy.name },
        ]}
      />
    </>
  );
}
