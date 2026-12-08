import Link from "next/link";
import { FileDown, FileSpreadsheet } from "lucide-react";
import { KpiCard, StackTable } from "@/components/kit";
import { PageHeader } from "@/components/layout/page-header";
import { Button } from "@/components/ui/button";
import { Card } from "@/components/ui/card";
import { MONTHS } from "@/lib/dates";
import { formatAmount, toCents } from "@/lib/money";
import { requireAdmin } from "@/server/auth/guards";
import type { FinanceFigures } from "@/server/finance-math";
import { financeReport, financeYears } from "@/server/services/finance";

export const metadata = { title: "Finance" };

const select = "h-10 max-w-64 rounded-lg border border-line bg-white px-3 text-sm";

const money = (v: string) => (
  <span className={toCents(v) < 0n ? "text-danger" : undefined}>{formatAmount(v)}</span>
);
const taxCell = (f: FinanceFigures) => (f.tax === null ? "—" : formatAmount(f.tax));

/** Share of a total to one decimal, from cents (no floating-point money). */
function share(part: string, total: string) {
  const t = toCents(total);
  if (t <= 0n) return "—";
  const permille = (toCents(part) * 1000n + t / 2n) / t;
  return `${permille / 10n}.${permille % 10n}%`;
}

/**
 * FR-8.2, FR-8.3, FR-8.4: income (confirmed payments minus refunds, LKR),
 * expenses, profit, estimated tax and profit after tax for a year or month;
 * by month, by expense category and by course; Excel and PDF export.
 */
export default async function FinancePage({
  searchParams,
}: {
  searchParams: Promise<{ year?: string; month?: string }>;
}) {
  await requireAdmin();
  const sp = await searchParams;
  const years = await financeYears();
  const year = years.includes(Number(sp.year)) ? Number(sp.year) : years[0]!;
  const m = Number(sp.month);
  const month = m >= 1 && m <= 12 ? m : undefined;
  const r = await financeReport(year, month);
  const t = r.totals;
  const period = month ? `${MONTHS[month - 1]} ${year}` : String(year);
  const exportHref = (format: string) =>
    `/api/exports/finance?year=${year}${month ? `&month=${month}` : ""}&format=${format}`;
  const monthRows = r.months.map((x) => ({ ...x, key: String(x.month) }));

  return (
    <>
      <PageHeader
        title="Finance"
        description="All figures in LKR. Income is confirmed student payments at their locked rates, minus refunds."
        actions={
          <>
            <Button asChild variant="outline">
              <a href={exportHref("xlsx")}>
                <FileSpreadsheet /> Excel
              </a>
            </Button>
            <Button asChild variant="outline">
              <a href={exportHref("pdf")}>
                <FileDown /> PDF
              </a>
            </Button>
          </>
        }
      />
      <form
        method="get"
        className="mb-5 flex flex-wrap items-end gap-2"
        aria-label="Choose the period"
      >
        <label className="grid gap-1 text-xs text-muted">
          Year
          <select name="year" defaultValue={String(year)} className={select}>
            {years.map((y) => (
              <option key={y}>{y}</option>
            ))}
          </select>
        </label>
        <label className="grid gap-1 text-xs text-muted">
          Month
          <select name="month" defaultValue={month ? String(month) : ""} className={select}>
            <option value="">Whole year</option>
            {MONTHS.map((mm, i) => (
              <option key={mm} value={i + 1}>
                {mm}
              </option>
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

      {r.taxPercent === null && (
        <p className="mb-5 rounded-xl bg-warning-50 px-4 py-3 text-sm text-warning">
          No tax rate yet: tax is not estimated. ACL&rsquo;s accountant sets it in{" "}
          <Link href="/admin/settings" className="font-medium underline">
            Settings
          </Link>
          .
        </p>
      )}

      <section
        aria-label={`Totals, ${period}`}
        className="mb-8 grid grid-cols-2 gap-3 lg:grid-cols-5"
      >
        <KpiCard
          label="Income"
          value={formatAmount(t.income)}
          hint={`${formatAmount(t.received)} received − ${formatAmount(t.refunded)} refunded`}
        />
        <KpiCard label="Expenses" value={formatAmount(t.expenses)} />
        <KpiCard
          label="Profit before tax"
          value={formatAmount(t.profit)}
          tone={toCents(t.profit) < 0n ? "danger" : "success"}
        />
        <KpiCard
          label={r.taxPercent === null ? "Estimated tax" : `Estimated tax (${r.taxPercent}%)`}
          value={t.tax === null ? "Not set" : formatAmount(t.tax)}
          hint="On positive profit only"
        />
        <KpiCard
          label="Profit after tax"
          value={formatAmount(t.afterTax)}
          tone={toCents(t.afterTax) < 0n ? "danger" : "accent"}
          className="col-span-2 lg:col-span-1"
        />
      </section>

      <section aria-labelledby="months-h" className="mb-8">
        <h2 id="months-h" className="mb-3 text-base font-semibold">
          By month, {year}
        </h2>
        <StackTable
          caption={`By month, ${year}`}
          rows={monthRows}
          rowKey={(x) => x.key}
          columns={[
            { key: "month", header: "Month", primary: true, cell: (x) => MONTHS[x.month - 1] },
            { key: "income", header: "Income", align: "right", cell: (x) => money(x.income) },
            { key: "expenses", header: "Expenses", align: "right", cell: (x) => money(x.expenses) },
            { key: "profit", header: "Profit", align: "right", cell: (x) => money(x.profit) },
            { key: "tax", header: "Tax", align: "right", cell: taxCell },
            { key: "after", header: "After tax", align: "right", cell: (x) => money(x.afterTax) },
          ]}
          footer={
            month
              ? undefined
              : {
                  month: "Year",
                  income: formatAmount(t.income),
                  expenses: formatAmount(t.expenses),
                  profit: formatAmount(t.profit),
                  tax: t.tax === null ? "—" : formatAmount(t.tax),
                  after: formatAmount(t.afterTax),
                }
          }
        />
        <p className="mt-2 text-xs text-muted">
          Each month&rsquo;s tax is on that month&rsquo;s own profit; the year&rsquo;s tax is on the
          year&rsquo;s profit, so they differ when some months make a loss.
        </p>
      </section>

      <div className="grid gap-5 lg:grid-cols-2">
        <Card>
          <h2 className="mb-3 text-base font-semibold">Expenses by category, {period}</h2>
          <StackTable
            caption={`Expenses by category, ${period}`}
            rows={r.byCategory}
            rowKey={(c) => c.category}
            emptyText="No expenses."
            columns={[
              { key: "category", header: "Category", primary: true, cell: (c) => c.category },
              { key: "amount", header: "LKR", align: "right", cell: (c) => formatAmount(c.amount) },
              {
                key: "share",
                header: "Share",
                align: "right",
                cell: (c) => share(c.amount, t.expenses),
              },
            ]}
            footer={
              r.byCategory.length
                ? { category: "Total", amount: formatAmount(t.expenses), share: "" }
                : undefined
            }
          />
          <Link
            href={`/admin/expenses?year=${year}${month ? `&month=${month}` : ""}`}
            className="mt-3 inline-block text-sm text-primary hover:underline"
          >
            See the expenses
          </Link>
        </Card>
        <Card>
          <h2 className="mb-3 text-base font-semibold">Profit by course, {period}</h2>
          <StackTable
            caption={`Profit by course, ${period}`}
            rows={r.byCourse}
            rowKey={(c) => c.courseId ?? "general"}
            emptyText="Nothing this period."
            columns={[
              {
                key: "course",
                header: "Course",
                wrap: true,
                primary: true,
                cell: (c) => (c.code ? `${c.name} (${c.code})` : c.name),
              },
              { key: "income", header: "Income", align: "right", cell: (c) => money(c.income) },
              {
                key: "expenses",
                header: "Expenses",
                align: "right",
                cell: (c) => money(c.expenses),
              },
              { key: "profit", header: "Profit", align: "right", cell: (c) => money(c.profit) },
            ]}
            footer={{
              course: "Total",
              income: formatAmount(t.income),
              expenses: formatAmount(t.expenses),
              profit: formatAmount(t.profit),
            }}
          />
          <p className="mt-2 text-xs text-muted">General expenses belong to no course.</p>
        </Card>
      </div>
    </>
  );
}
