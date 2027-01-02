import Link from "next/link";
import { Filter } from "lucide-react";
import { ExportButton, KpiCard, StackTable } from "@/components/kit";
import { PageHeader } from "@/components/layout/page-header";
import { Button } from "@/components/ui/button";
import { MONTHS } from "@/lib/dates";
import { formatAmount, formatMoney, fromCents, toCents } from "@/lib/money";
import { readQuery, readSort, SORTS } from "@/lib/table";
import { requireAdmin } from "@/server/auth/guards";
import { coursesWithBatches } from "@/server/services/courses";
import {
  batchMoney,
  listPayments,
  monthCourseMatrix,
  paymentYears,
  sumBatchMoney,
  type PaymentFilters,
} from "@/server/services/payments";
import { colomboToday } from "@/server/status";
import { PaymentsTable } from "./payments-table";
import { ratesMap } from "./refs";

export const metadata = { title: "All payments" };

const UUID = /^[0-9a-f-]{36}$/i;
const STATUSES = ["confirmed", "pending", "rejected"] as const;

type Search = {
  year?: string;
  month?: string;
  course?: string;
  batch?: string;
  status?: string;
  page?: string;
  q?: string;
  sort?: string;
};

function readFilters(sp: Search, years: number[]) {
  const year = years.includes(Number(sp.year)) ? Number(sp.year) : years[0]!;
  const month = Number(sp.month);
  return {
    year,
    month: month >= 1 && month <= 12 ? month : undefined,
    courseId: sp.course && UUID.test(sp.course) ? sp.course : undefined,
    batchId: sp.batch && UUID.test(sp.batch) ? sp.batch : undefined,
    status: STATUSES.includes(sp.status as never)
      ? (sp.status as PaymentFilters["status"])
      : undefined,
    page: Math.max(1, Number(sp.page) || 1),
    q: readQuery(sp.q),
    sort: readSort("money", sp.sort, "newest"),
  } satisfies PaymentFilters;
}

const select = "h-10 max-w-64 rounded-lg border border-line bg-white px-3 text-sm";

/** All payments across courses (FR-7.6, FR-7.7): filters, LKR totals, month × course, a card per course. */
export default async function AllPaymentsPage({ searchParams }: { searchParams: Promise<Search> }) {
  await requireAdmin();
  const years = await paymentYears();
  const f = readFilters(await searchParams, years);
  const [result, matrix, money, courses, rates] = await Promise.all([
    listPayments(f),
    monthCourseMatrix(f.year),
    batchMoney(),
    coursesWithBatches(),
    ratesMap(),
  ]);
  const t = result.totals;
  const query = {
    year: String(f.year),
    month: f.month ? String(f.month) : undefined,
    course: f.courseId,
    batch: f.batchId,
    status: f.status,
  };
  const months = f.year === colomboToday().getUTCFullYear() ? colomboToday().getUTCMonth() + 1 : 12;
  const cell = (m: number, c: string) => matrix.find((x) => x.month === m && x.courseId === c)?.lkr;
  const monthTotal = (m: number) =>
    fromCents(matrix.filter((x) => x.month === m).reduce<bigint>((s, x) => s + toCents(x.lkr), 0n));
  const courseTotal = (c: string) =>
    fromCents(
      matrix.filter((x) => x.courseId === c).reduce<bigint>((s, x) => s + toCents(x.lkr), 0n),
    );
  const yearTotal = fromCents(matrix.reduce<bigint>((s, x) => s + toCents(x.lkr), 0n));

  return (
    <>
      <PageHeader
        title="All payments"
        description="Every payment across courses. LKR values use each payment's locked rate; refunds are deducted."
        actions={<ExportButton table="payments" query={{ ...query, q: f.q, sort: f.sort }} />}
      />

      <form
        method="get"
        className="mb-5 flex flex-wrap items-end gap-2"
        aria-label="Filter payments"
      >
        {f.q && <input type="hidden" name="q" value={f.q} />}
        <input type="hidden" name="sort" value={f.sort} />
        <label className="grid gap-1 text-xs text-muted">
          Year
          <select name="year" defaultValue={String(f.year)} className={select}>
            {years.map((y) => (
              <option key={y}>{y}</option>
            ))}
          </select>
        </label>
        <label className="grid gap-1 text-xs text-muted">
          Month
          <select name="month" defaultValue={f.month ? String(f.month) : ""} className={select}>
            <option value="">All months</option>
            {MONTHS.map((m, i) => (
              <option key={m} value={i + 1}>
                {m}
              </option>
            ))}
          </select>
        </label>
        <label className="grid gap-1 text-xs text-muted">
          Course
          <select name="course" defaultValue={f.courseId ?? ""} className={select}>
            <option value="">All courses</option>
            {courses.map((c) => (
              <option key={c.id} value={c.id}>
                {c.name}
              </option>
            ))}
          </select>
        </label>
        <label className="grid gap-1 text-xs text-muted">
          Batch
          <select name="batch" defaultValue={f.batchId ?? ""} className={select}>
            <option value="">All batches</option>
            {courses.flatMap((c) =>
              c.batches.map((b) => (
                <option key={b.id} value={b.id}>
                  {c.code} · {b.code}
                </option>
              )),
            )}
          </select>
        </label>
        <label className="grid gap-1 text-xs text-muted">
          Status
          <select name="status" defaultValue={f.status ?? ""} className={select}>
            <option value="">Any status</option>
            <option value="confirmed">Confirmed</option>
            <option value="pending">Awaiting check</option>
            <option value="rejected">Rejected</option>
          </select>
        </label>
        <Button type="submit" variant="outline">
          <Filter /> Apply
        </Button>
      </form>

      <div className="mb-6 grid grid-cols-2 gap-3 tab:grid-cols-4">
        <KpiCard
          label="Received (LKR)"
          value={formatAmount(t.receivedLkr)}
          hint={`${t.confirmedCount} confirmed`}
        />
        <KpiCard label="Refunded (LKR)" value={formatAmount(t.refundedLkr)} />
        <KpiCard label="Net (LKR)" value={formatAmount(t.netLkr)} tone="success" />
        <Link
          href={`?${new URLSearchParams({ year: String(f.year), status: "pending" })}`}
          className="block"
        >
          <KpiCard
            label="Awaiting check"
            value={t.pendingCount}
            tone={t.pendingCount ? "accent" : "default"}
            hint="Not counted until confirmed"
          />
        </Link>
      </div>

      <PaymentsTable
        rows={result.rows}
        rates={rates}
        emptyText="No payments match these filters."
        paging={{
          page: result.page,
          total: result.total,
          q: f.q,
          sort: f.sort,
          sorts: SORTS.money,
          query,
        }}
      />

      <section className="mt-10" aria-labelledby="matrix-h">
        <StackTable
          kind="summary"
          caption="LKR received by month and course"
          title={`LKR received by month, ${f.year}`}
          titleId="matrix-h"
          rows={MONTHS.slice(0, months).map((name, i) => ({ name, month: i + 1 }))}
          rowKey={(m) => m.name}
          columns={[
            { key: "month", header: "Month", primary: true, cell: (m) => m.name },
            ...courses.map((c) => ({
              key: c.id,
              header: c.code,
              align: "right" as const,
              cell: (m: { month: number }) => {
                const lkr = cell(m.month, c.id);
                return lkr ? formatAmount(lkr) : <span className="text-muted">–</span>;
              },
            })),
            {
              key: "total",
              header: "Total",
              align: "right",
              cell: (m) => <strong>{formatAmount(monthTotal(m.month))}</strong>,
            },
          ]}
          footer={{
            month: f.year,
            ...Object.fromEntries(courses.map((c) => [c.id, formatAmount(courseTotal(c.id))])),
            total: formatAmount(yearTotal),
          }}
        />
        <p className="mt-2 text-sm text-muted">
          Confirmed payments by payment date, minus refunds by refund date.
        </p>
      </section>

      <section className="mt-10" aria-labelledby="courses-h">
        <h2 id="courses-h" className="mb-3 text-lg font-semibold">
          By course and batch
        </h2>
        <div className="grid gap-4 xl:grid-cols-2">
          {courses.map((c) => {
            const rows = money.filter((r) => r.courseId === c.id);
            const sum = sumBatchMoney(rows);
            const of = (id: string) => rows.find((x) => x.batchId === id);
            return (
              <StackTable
                key={c.id}
                kind="summary"
                caption={`${c.name} by ${c.grouping === "batch" ? "batch" : "session"}`}
                title={`${c.name} (${c.currency})`}
                titleAs="h3"
                rows={c.batches}
                rowKey={(b) => b.id}
                emptyText="Nothing here yet."
                columns={[
                  {
                    key: "batch",
                    header: c.grouping === "batch" ? "Batch" : "Session",
                    primary: true,
                    cell: (b) => (
                      <>
                        <Link
                          href={`/admin/courses/${c.id}/${b.id}/payments`}
                          className="font-medium text-primary hover:underline"
                        >
                          {b.code}
                        </Link>{" "}
                        <span className="text-xs font-normal text-muted">
                          {of(b.id)?.students ?? 0}
                        </span>
                      </>
                    ),
                  },
                  {
                    key: "fee",
                    header: "Fee",
                    align: "right",
                    cell: (b) => formatAmount(of(b.id)?.net ?? "0"),
                  },
                  {
                    key: "paid",
                    header: "Paid",
                    align: "right",
                    cell: (b) => formatAmount(of(b.id)?.paid ?? "0"),
                  },
                  {
                    key: "outstanding",
                    header: "Outstanding",
                    align: "right",
                    cell: (b) => formatAmount(of(b.id)?.outstanding ?? "0"),
                  },
                ]}
                footer={{
                  batch: "Total",
                  fee: formatMoney(sum.net, c.currency),
                  paid: formatMoney(sum.paid, c.currency),
                  outstanding: formatMoney(sum.outstanding, c.currency),
                }}
              />
            );
          })}
        </div>
      </section>
    </>
  );
}
