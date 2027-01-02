import Link from "next/link";
import { ExportButton, KpiCard, StackTable } from "@/components/kit";
import { PageHeader } from "@/components/layout/page-header";
import { EXPENSE_CATEGORIES } from "@/lib/finance";
import { MONTHS, formatDay, toDateInputValue } from "@/lib/dates";
import { formatAmount, formatMoney } from "@/lib/money";
import { readQuery, readSort, SORTS } from "@/lib/table";
import { requireAdmin } from "@/server/auth/guards";
import { listCourses } from "@/server/services/courses";
import { financeYears, listExpenses } from "@/server/services/finance";
import { ratesMap, todayInput } from "../payments/refs";
import { AddExpenseButton, ExpenseActions } from "./expenses-client";

export const metadata = { title: "Expenses" };

const UUID = /^[0-9a-f-]{36}$/i;
const select = "h-10 max-w-64 rounded-lg border border-line bg-white px-3 text-sm";

type Search = {
  q?: string;
  sort?: string;
  year?: string;
  month?: string;
  category?: string;
  course?: string;
  page?: string;
};

/** FR-8.1: expenses with category, course, currency, locked LKR rate and receipts. */
export default async function ExpensesPage({ searchParams }: { searchParams: Promise<Search> }) {
  await requireAdmin();
  const sp = await searchParams;
  const years = await financeYears();
  const year = years.includes(Number(sp.year)) ? Number(sp.year) : years[0]!;
  const m = Number(sp.month);
  const month = m >= 1 && m <= 12 ? m : undefined;
  const category = EXPENSE_CATEGORIES.includes(sp.category as never) ? sp.category : undefined;
  const course =
    sp.course === "general" || (sp.course && UUID.test(sp.course)) ? sp.course : undefined;
  const page = Math.max(1, Number(sp.page) || 1);
  const q = readQuery(sp.q);
  const sort = readSort("money", sp.sort, "newest");
  const [list, courses, rates] = await Promise.all([
    listExpenses({ year, month, category, course, q, sort, page }),
    listCourses(),
    ratesMap(),
  ]);
  const courseOptions = courses.map((c) => ({ value: c.id, label: `${c.name} (${c.code})` }));
  const today = todayInput();
  const period = month ? `${MONTHS[month - 1]} ${year}` : String(year);

  return (
    <>
      <PageHeader
        title="Expenses"
        description="Each expense is converted to LKR at the rate entered, locked once saved. Totals feed Finance."
        actions={
          <>
            <ExportButton table="expenses" query={{ year, month, category, course, q, sort }} />
            <AddExpenseButton rates={rates} today={today} courses={courseOptions} />
          </>
        }
      />
      <div className="mb-5 flex flex-wrap items-end gap-3">
        <form method="get" className="flex flex-wrap items-end gap-2" aria-label="Filter expenses">
          {q && <input type="hidden" name="q" value={q} />}
          <input type="hidden" name="sort" value={sort} />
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
          <label className="grid gap-1 text-xs text-muted">
            Category
            <select name="category" defaultValue={category ?? ""} className={select}>
              <option value="">All categories</option>
              {EXPENSE_CATEGORIES.map((c) => (
                <option key={c}>{c}</option>
              ))}
            </select>
          </label>
          <label className="grid gap-1 text-xs text-muted">
            Course
            <select name="course" defaultValue={course ?? ""} className={select}>
              <option value="">All</option>
              <option value="general">General</option>
              {courseOptions.map((c) => (
                <option key={c.value} value={c.value}>
                  {c.label}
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
        <KpiCard
          className="min-w-48"
          label={`Expenses, ${period} (LKR)`}
          value={formatAmount(list.totalLkr)}
          hint={`${list.total} expense${list.total === 1 ? "" : "s"}`}
        />
      </div>
      <StackTable
        caption={`Expenses, ${period}`}
        paging={{
          page,
          total: list.total,
          q,
          sort,
          sorts: SORTS.money,
          query: { year: String(year), month: month ? String(month) : undefined, category, course },
        }}
        rows={list.rows}
        rowKey={(r) => r.id}
        emptyText="No expenses for this period."
        columns={[
          {
            key: "description",
            header: "Description",
            wrap: true,
            primary: true,
            cell: (r) => (
              <span className="inline-flex flex-col">
                <span className="font-medium">{r.description}</span>
                {r.note && <span className="text-xs text-muted">{r.note}</span>}
              </span>
            ),
          },
          { key: "date", header: "Date", cell: (r) => formatDay(r.date) },
          { key: "category", header: "Category", cell: (r) => r.category },
          {
            key: "course",
            header: "Course",
            wrap: true,
            cell: (r) =>
              r.course ? (
                <Link
                  href={`/admin/courses/${r.course.id}`}
                  className="text-primary hover:underline"
                >
                  {r.course.code}
                </Link>
              ) : (
                "General"
              ),
          },
          {
            key: "amount",
            header: "Amount",
            align: "right",
            cell: (r) => (
              <span className="inline-flex flex-col items-end">
                <span>{formatMoney(r.amount, r.currency)}</span>
                {r.currency !== "LKR" && (
                  <span className="text-xs text-muted">@ {r.rateToLkr.toFixed(4)}</span>
                )}
              </span>
            ),
          },
          { key: "lkr", header: "LKR", align: "right", cell: (r) => formatAmount(r.amountLkr) },
          { key: "method", header: "Paid by", hideOnCard: true, cell: (r) => r.method ?? "—" },
          {
            key: "actions",
            header: "",
            align: "right",
            cell: (r) => (
              <ExpenseActions
                today={today}
                courses={courseOptions}
                expense={{
                  id: r.id,
                  label: r.description,
                  date: toDateInputValue(r.date),
                  category: r.category,
                  description: r.description,
                  courseId: r.courseId,
                  method: r.method,
                  note: r.note,
                  receipts: r.receipts.map((f) => ({ id: f.id, name: f.name, size: f.size })),
                }}
              />
            ),
          },
        ]}
      />
    </>
  );
}
