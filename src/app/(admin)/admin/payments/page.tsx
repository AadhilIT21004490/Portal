import Link from "next/link";
import { Filter } from "lucide-react";
import { ExportButton, KpiCard, Pager } from "@/components/kit";
import { PageHeader } from "@/components/layout/page-header";
import { Button } from "@/components/ui/button";
import { Card } from "@/components/ui/card";
import { MONTHS } from "@/lib/dates";
import { formatAmount, formatMoney, fromCents, toCents } from "@/lib/money";
import { requireAdmin } from "@/server/auth/guards";
import { coursesWithBatches } from "@/server/services/courses";
import {
  batchMoney,
  listPayments,
  monthCourseMatrix,
  PAYMENT_PAGE_SIZE,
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
};

function readFilters(sp: Search, years: number[]): PaymentFilters & { year: number } {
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
  };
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
  const pages = Math.max(1, Math.ceil(result.total / PAYMENT_PAGE_SIZE));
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
        actions={<ExportButton table="payments" query={query} />}
      />

      <form
        method="get"
        className="mb-5 flex flex-wrap items-end gap-2"
        aria-label="Filter payments"
      >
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
      />
      <Pager page={result.page} pages={pages} query={query} />

      <section className="mt-10" aria-labelledby="matrix-h">
        <h2 id="matrix-h" className="mb-1 text-lg font-semibold">
          LKR received by month, {f.year}
        </h2>
        <p className="mb-3 text-sm text-muted">
          Confirmed payments by payment date, minus refunds by refund date.
        </p>
        <div
          className="overflow-x-auto rounded-2xl border border-line bg-white"
          tabIndex={0}
          role="region"
          aria-label="LKR received by month"
        >
          <table className="w-full text-sm">
            <caption className="sr-only">LKR received by month and course</caption>
            <thead className="bg-primary-50 text-xs text-primary-800 uppercase">
              <tr>
                <th scope="col" className="px-3 py-2 text-left">
                  Month
                </th>
                {courses.map((c) => (
                  <th key={c.id} scope="col" className="px-3 py-2 text-right whitespace-nowrap">
                    {c.code}
                  </th>
                ))}
                <th scope="col" className="px-3 py-2 text-right">
                  Total
                </th>
              </tr>
            </thead>
            <tbody className="divide-y divide-line tabular-nums">
              {MONTHS.slice(0, months).map((m, i) => (
                <tr key={m}>
                  <th scope="row" className="px-3 py-2 text-left font-medium">
                    {m}
                  </th>
                  {courses.map((c) => (
                    <td key={c.id} className="px-3 py-2 text-right">
                      {cell(i + 1, c.id) ? (
                        formatAmount(cell(i + 1, c.id)!)
                      ) : (
                        <span className="text-muted">–</span>
                      )}
                    </td>
                  ))}
                  <td className="px-3 py-2 text-right font-semibold">
                    {formatAmount(monthTotal(i + 1))}
                  </td>
                </tr>
              ))}
            </tbody>
            <tfoot className="border-t-2 border-line bg-page/60 font-semibold tabular-nums">
              <tr>
                <th scope="row" className="px-3 py-2 text-left">
                  {f.year}
                </th>
                {courses.map((c) => (
                  <td key={c.id} className="px-3 py-2 text-right">
                    {formatAmount(courseTotal(c.id))}
                  </td>
                ))}
                <td className="px-3 py-2 text-right">{formatAmount(yearTotal)}</td>
              </tr>
            </tfoot>
          </table>
        </div>
      </section>

      <section className="mt-10" aria-labelledby="courses-h">
        <h2 id="courses-h" className="mb-3 text-lg font-semibold">
          By course and batch
        </h2>
        <div className="grid gap-4 lg:grid-cols-2">
          {courses.map((c) => {
            const rows = money.filter((r) => r.courseId === c.id);
            const sum = sumBatchMoney(rows);
            return (
              <Card key={c.id}>
                <h3 className="mb-3 font-semibold">
                  {c.name} <span className="text-sm font-normal text-muted">({c.currency})</span>
                </h3>
                <table className="w-full text-sm tabular-nums">
                  <thead className="text-xs text-muted uppercase">
                    <tr>
                      <th className="py-1 text-left font-medium">
                        {c.grouping === "batch" ? "Batch" : "Session"}
                      </th>
                      <th className="py-1 text-right font-medium">Fee</th>
                      <th className="py-1 text-right font-medium">Paid</th>
                      <th className="py-1 text-right font-medium">Outstanding</th>
                    </tr>
                  </thead>
                  <tbody className="divide-y divide-line">
                    {c.batches.map((b) => {
                      const r = rows.find((x) => x.batchId === b.id);
                      return (
                        <tr key={b.id}>
                          <td className="py-1.5">
                            <Link
                              href={`/admin/courses/${c.id}/${b.id}/payments`}
                              className="text-primary hover:underline"
                            >
                              {b.code}
                            </Link>{" "}
                            <span className="text-xs text-muted">{r?.students ?? 0}</span>
                          </td>
                          <td className="py-1.5 text-right">{formatAmount(r?.net ?? "0")}</td>
                          <td className="py-1.5 text-right">{formatAmount(r?.paid ?? "0")}</td>
                          <td className="py-1.5 text-right">
                            {formatAmount(r?.outstanding ?? "0")}
                          </td>
                        </tr>
                      );
                    })}
                  </tbody>
                  <tfoot className="border-t-2 border-line font-semibold">
                    <tr>
                      <td className="py-1.5">Total</td>
                      <td className="py-1.5 text-right">{formatMoney(sum.net, c.currency)}</td>
                      <td className="py-1.5 text-right">{formatMoney(sum.paid, c.currency)}</td>
                      <td className="py-1.5 text-right">
                        {formatMoney(sum.outstanding, c.currency)}
                      </td>
                    </tr>
                  </tfoot>
                </table>
              </Card>
            );
          })}
        </div>
      </section>
    </>
  );
}
