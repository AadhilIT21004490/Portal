import * as React from "react";
import Link from "next/link";
import { ArrowRight, TrendingDown, TrendingUp } from "lucide-react";
import { ExportButton, StackTable } from "@/components/kit";
import { PageHeader } from "@/components/layout/page-header";
import { Card } from "@/components/ui/card";
import { cn } from "@/lib/cn";
import { MONTHS } from "@/lib/dates";
import { formatAmount, formatMoney, toCents } from "@/lib/money";
import { requireAdmin } from "@/server/auth/guards";
import { countShare } from "@/server/insights-math";
import { insightCourses, insightsReport, insightYears } from "@/server/services/insights";
import {
  CourseChart,
  MoneyChart,
  OverdueChart,
  PeopleChart,
  RateRing,
  SourceDonut,
  Sparkline,
} from "./charts";

export const metadata = { title: "Insights" };

const select = "h-10 max-w-64 rounded-lg border border-line bg-white px-3 text-sm";
const TOP_BATCHES = 8;
const TOP_OVERDUE = 5;

const pct = (v: number | null) => (v === null ? "—" : `${v}%`);
const plural = (n: number, word: string) => `${n} ${word}${n === 1 ? "" : "s"}`;

/** Insights (FR-2.7): six KPIs as tiles, then charts and tables behind each one. */
export default async function InsightsPage({
  searchParams,
}: {
  searchParams: Promise<{ year?: string; course?: string }>;
}) {
  await requireAdmin();
  const sp = await searchParams;
  const [{ years, current }, courses] = await Promise.all([insightYears(), insightCourses()]);
  const year = years.includes(Number(sp.year)) ? Number(sp.year) : current;
  const course = courses.find((c) => c.id === sp.course);
  const r = await insightsReport(year, course?.id);

  // Months still ahead have no value yet, rather than zero.
  const past = r.months.filter((m) => m.month <= r.lastMonth);
  const change = r.enrolments.current - r.enrolments.previous;
  const against = r.thisYear ? MONTHS[(r.lastMonth + 10) % 12] : String(year - 1);
  const topSource = r.sources.rows[0];
  const approx = r.estimated ? " Foreign fees use today's exchange rate." : "";

  return (
    <>
      <PageHeader
        title="Insights"
        description="How enrolments, payments and profit are doing. Money is in LKR."
        actions={<ExportButton table="insights" query={{ year, course: course?.id }} />}
      />
      <form
        method="get"
        className="mb-5 flex flex-wrap items-end gap-2"
        aria-label="Choose the year and course"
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
          Course
          <select name="course" defaultValue={course?.id ?? ""} className={select}>
            <option value="">All courses</option>
            {courses.map((c) => (
              <option key={c.id} value={c.id}>
                {c.name}
              </option>
            ))}
          </select>
        </label>
        <button
          type="submit"
          className="h-10 rounded-lg border border-line bg-white px-4 text-sm font-medium hover:bg-gray-50"
        >
          Show
        </button>
      </form>

      {r.missingRates.length > 0 && (
        <p className="mb-5 rounded-xl bg-warning-50 px-4 py-3 text-sm text-warning">
          No exchange rate for {r.missingRates.join(", ")}, so those fees and balances are left out.{" "}
          <Link href="/admin/settings/exchange-rates" className="font-medium underline">
            Set the rate
          </Link>
          .
        </p>
      )}

      <section aria-label="Key figures" className="mb-5 grid gap-4 tab:grid-cols-2 xl:grid-cols-3">
        <Tile
          label="Collection rate"
          period="Today"
          value={pct(r.collection.rate)}
          hint={`${formatMoney(r.collection.outstanding, "LKR")} still to collect`}
          aside={<RateRing value={r.collection.rate} label="Collection rate" />}
        />
        <Tile
          label="Overdue"
          period="Today"
          value={formatMoney(r.overdue.total, "LKR")}
          hint={plural(r.overdue.students, "student")}
        />
        <Tile
          label="New enrolments"
          period={r.thisYear ? `${MONTHS[r.lastMonth - 1]} ${year}` : String(year)}
          value={r.enrolments.current}
          hint={<Change change={change} against={against!} />}
          aside={<Sparkline values={past.map((m) => m.enrolments)} />}
        />
        <Tile
          label="Registrations approved"
          period={String(year)}
          value={pct(r.approvals.rate)}
          hint={`${r.approvals.approved} of ${r.approvals.total}, ${r.approvals.waiting} waiting`}
          aside={<RateRing value={r.approvals.rate} label="Registrations approved" />}
        />
        <Tile
          label="Top source of students"
          period={String(year)}
          value={topSource?.students ? topSource.source : "—"}
          hint={
            topSource?.students
              ? `${topSource.students} of ${plural(r.sources.students, "student")}`
              : "No new students"
          }
        />
        <Tile
          label="Profit margin"
          period={String(year)}
          value={pct(r.margin.rate)}
          danger={toCents(r.margin.profit) < 0n}
          hint={`${formatMoney(r.margin.profit, "LKR")} profit before tax`}
        />
      </section>

      <div className="grid gap-5 xl:grid-cols-3">
        <Panel
          title="Registrations and enrolments"
          note={`By month, ${year}`}
          href="/admin/registrations"
          className="xl:col-span-2"
        >
          <PeopleChart
            data={r.months.map((m) => ({
              month: MONTHS[m.month - 1]!,
              registrations: m.registrations,
              enrolments: m.month <= r.lastMonth ? m.enrolments : null,
            }))}
          />
          <Numbers>
            <StackTable
              kind="embedded"
              caption={`Registrations and enrolments by month, ${year}`}
              rows={past}
              rowKey={(m) => String(m.month)}
              columns={[
                { key: "m", header: "Month", primary: true, cell: (m) => MONTHS[m.month - 1] },
                { key: "r", header: "Registrations", align: "right", cell: (m) => m.registrations },
                { key: "e", header: "Enrolments", align: "right", cell: (m) => m.enrolments },
              ]}
            />
          </Numbers>
        </Panel>

        <Panel title="Students by source" note={`New students, ${year}`}>
          {r.sources.students ? (
            <SourceDonut
              total={r.sources.students}
              groups={r.sources.groups.map((g) => ({
                ...g,
                share: pct(countShare(g.students, r.sources.students)),
              }))}
            />
          ) : (
            <Empty>No new students in {year}.</Empty>
          )}
        </Panel>

        <Panel
          title="Collection by batch"
          note={`Today, most owed first.${approx}`}
          href="/admin/payments"
          className="xl:col-span-2"
        >
          <BarTable
            caption="Collection by batch"
            head={["Batch", "Still to collect", "Collected"]}
            empty="No fees to collect."
            rows={r.collection.rows.slice(0, TOP_BATCHES).map((b) => ({
              key: b.batchId,
              name: (
                <Link
                  href={`/admin/courses/${b.courseId}/${b.batchId}/payments`}
                  className="font-medium text-primary hover:underline"
                >
                  {b.name}
                </Link>
              ),
              sub: plural(b.students, "student"),
              value: formatAmount(b.outstanding),
              rate: b.rate,
            }))}
          />
          {r.collection.rows.length > TOP_BATCHES && (
            <p className="mt-3 text-xs text-muted">
              {r.collection.rows.length - TOP_BATCHES} more in the Excel file.
            </p>
          )}
        </Panel>

        <Panel title="Overdue by age" note={`Today.${approx}`}>
          {r.overdue.rows.length ? (
            <>
              <OverdueChart data={r.overdue.ages} />
              <Numbers>
                <StackTable
                  kind="embedded"
                  caption="Overdue balances by age"
                  rows={r.overdue.ages}
                  rowKey={(a) => a.age}
                  columns={[
                    { key: "a", header: "Overdue", primary: true, cell: (a) => a.age },
                    { key: "n", header: "Balances", align: "right", cell: (a) => a.count },
                    {
                      key: "m",
                      header: "LKR",
                      align: "right",
                      cell: (a) => formatAmount(a.amount),
                    },
                  ]}
                />
              </Numbers>
              <h3 className="mt-5 mb-1 text-sm font-semibold">Call first</h3>
              <ul className="divide-y divide-line text-sm">
                {r.overdue.rows.slice(0, TOP_OVERDUE).map((o) => (
                  <li key={o.enrolmentId} className="flex items-center justify-between gap-3 py-2">
                    <span className="min-w-0">
                      <Link
                        href={`/admin/students/${o.studentId}`}
                        className="block truncate font-medium text-primary hover:underline"
                      >
                        {o.name}
                      </Link>
                      <span className="text-xs text-muted">
                        {o.batch}, {plural(o.daysLate, "day")} late
                      </span>
                    </span>
                    <span className="shrink-0 tabular-nums">
                      {formatMoney(o.balance, o.currency)}
                    </span>
                  </li>
                ))}
              </ul>
            </>
          ) : (
            <Empty>Nothing is overdue.</Empty>
          )}
        </Panel>
      </div>

      <div className="mt-5 grid gap-5 xl:grid-cols-2">
        <Panel title="Enrolments by course" note={`By month, ${year}`}>
          <CourseChart
            courses={r.courses}
            data={r.months.map((m) => ({
              month: MONTHS[m.month - 1]!,
              counts: Object.fromEntries(m.byCourse.map((c) => [c.courseId, c.count])),
            }))}
          />
          <Numbers>
            <StackTable
              kind="embedded"
              caption={`Enrolments by course and month, ${year}`}
              rows={past}
              rowKey={(m) => String(m.month)}
              columns={[
                { key: "m", header: "Month", primary: true, cell: (m) => MONTHS[m.month - 1] },
                ...r.courses.map((c) => ({
                  key: c.id,
                  header: c.code,
                  align: "right" as const,
                  cell: (m: (typeof past)[number]) =>
                    m.byCourse.find((x) => x.courseId === c.id)?.count ?? 0,
                })),
              ]}
            />
          </Numbers>
        </Panel>

        <Panel
          title="Income and expenses"
          note={
            course ? `${course.name} only, by month, ${year}` : `All courses and general, ${year}`
          }
          href={`/admin/finance?year=${year}`}
        >
          <MoneyChart
            data={r.months.map((m) => ({
              month: MONTHS[m.month - 1]!,
              income: m.month <= r.lastMonth ? m.income : null,
              expenses: m.month <= r.lastMonth ? m.expenses : null,
            }))}
          />
          <Numbers>
            <StackTable
              kind="embedded"
              caption={`Income and expenses by month, ${year}`}
              rows={past}
              rowKey={(m) => String(m.month)}
              columns={[
                { key: "m", header: "Month", primary: true, cell: (m) => MONTHS[m.month - 1] },
                {
                  key: "i",
                  header: "Income",
                  align: "right",
                  cell: (m) => formatAmount(m.income),
                },
                {
                  key: "x",
                  header: "Expenses",
                  align: "right",
                  cell: (m) => formatAmount(m.expenses),
                },
              ]}
            />
          </Numbers>
        </Panel>
      </div>

      <div className="mt-5 grid gap-5 xl:grid-cols-3">
        <Panel title="Profit margin by course" note={String(year)}>
          <BarTable
            caption={`Profit margin by course, ${year}`}
            head={["Course", "Profit", "Margin"]}
            empty={`No income or expenses in ${year}.`}
            rows={r.margin.byCourse.map((c) => ({
              key: c.courseId ?? "general",
              name: c.code || c.name,
              sub: c.code ? c.name : "Expenses of no one course",
              value: formatAmount(c.profit),
              danger: toCents(c.profit) < 0n,
              rate: c.rate,
            }))}
          />
        </Panel>
        <Panel title="Approval rate by course" note={`Registrations received in ${year}`}>
          <BarTable
            caption={`Approval rate by course, ${year}`}
            head={["Course", "Approved", "Rate"]}
            empty={`No registrations in ${year}.`}
            rows={r.approvals.byCourse.map((c) => ({
              key: c.courseId,
              name: c.code,
              sub: c.name,
              value: `${c.approved} of ${c.total}`,
              rate: c.rate,
            }))}
          />
        </Panel>
        <Panel title="Income by source" note={`Every answer, ${year}`}>
          <BarTable
            caption={`Students and income by source, ${year}`}
            head={["Source", "Income", "Students"]}
            empty={`No students or income in ${year}.`}
            rows={r.sources.rows.map((s) => ({
              key: s.source,
              name: s.source,
              sub: plural(s.students, "new student"),
              value: formatAmount(s.income),
              rate: s.share,
            }))}
          />
        </Panel>
      </div>
    </>
  );
}

function Tile({
  label,
  period,
  value,
  hint,
  aside,
  danger,
}: {
  label: string;
  period: string;
  value: React.ReactNode;
  hint: React.ReactNode;
  aside?: React.ReactNode;
  danger?: boolean;
}) {
  return (
    <Card className="flex min-h-32 items-center justify-between gap-3">
      <div className="min-w-0">
        <p className="text-sm font-medium">
          {label} <span className="font-normal text-muted">· {period}</span>
        </p>
        <p
          className={cn(
            "mt-1.5 font-display text-2xl font-bold break-words",
            danger && "text-danger",
          )}
        >
          {value}
        </p>
        <p className="mt-1 text-xs text-muted">{hint}</p>
      </div>
      {aside}
    </Card>
  );
}

function Change({ change, against }: { change: number; against: string }) {
  if (change === 0) return <>Same as {against}</>;
  const Icon = change > 0 ? TrendingUp : TrendingDown;
  return (
    <span
      className={cn(
        "inline-flex items-center gap-1 font-medium",
        change > 0 ? "text-success" : "text-danger",
      )}
    >
      <Icon className="size-3.5" aria-hidden />
      {Math.abs(change)} {change > 0 ? "more" : "fewer"} than {against}
    </span>
  );
}

function Panel({
  title,
  note,
  href,
  className,
  children,
}: {
  title: string;
  note: string;
  href?: string;
  className?: string;
  children: React.ReactNode;
}) {
  const id = React.useId();
  return (
    <section
      aria-labelledby={id}
      className={cn("min-w-0 rounded-2xl border border-line bg-white shadow-sm", className)}
    >
      <div className="flex items-center justify-between gap-3 border-b border-line px-5 py-4">
        <div className="border-l-3 border-primary pl-3">
          <h2 id={id} className="text-base font-semibold">
            {title}
          </h2>
          <p className="text-xs text-muted">{note}</p>
        </div>
        {href && (
          <Link
            href={href}
            aria-label={`View all: ${title}`}
            className="flex shrink-0 items-center gap-1 rounded-lg bg-primary-50 px-3 py-1.5 text-sm font-medium text-primary hover:bg-primary-100"
          >
            View all <ArrowRight className="size-4" aria-hidden />
          </Link>
        )}
      </div>
      <div className="p-5">{children}</div>
    </section>
  );
}

/** The same figures as a table, for anyone who cannot read the chart. */
function Numbers({ children }: { children: React.ReactNode }) {
  return (
    <details className="mt-4 text-sm">
      <summary className="w-fit cursor-pointer font-medium text-primary">Show the numbers</summary>
      <div className="mt-3">{children}</div>
    </details>
  );
}

function Empty({ children }: { children: React.ReactNode }) {
  return (
    <p className="rounded-xl border border-dashed border-line px-4 py-10 text-center text-sm text-muted">
      {children}
    </p>
  );
}

/** Name, figure, and a percentage drawn as a bar. */
function BarTable({
  caption,
  head,
  rows,
  empty,
}: {
  caption: string;
  head: [string, string, string];
  rows: {
    key: string;
    name: React.ReactNode;
    sub: string;
    value: string;
    rate: number | null;
    danger?: boolean;
  }[];
  empty: string;
}) {
  if (!rows.length) return <Empty>{empty}</Empty>;
  return (
    <table className="w-full border-collapse text-sm">
      <caption className="sr-only">{caption}</caption>
      <thead className="text-left">
        <tr>
          <th scope="col" className="border border-line px-3 py-2.5 font-semibold">
            {head[0]}
          </th>
          <th scope="col" className="border border-line px-3 py-2.5 text-right font-semibold">
            {head[1]}
          </th>
          <th scope="col" className="w-[30%] border border-line px-3 py-2.5 font-semibold">
            {head[2]}
          </th>
        </tr>
      </thead>
      <tbody>
        {rows.map((r) => (
          <tr key={r.key}>
            <td className="border border-line px-3 py-2.5">
              <span className="block font-medium">{r.name}</span>
              <span className="block text-xs text-muted">{r.sub}</span>
            </td>
            <td
              className={cn(
                "border border-line px-3 py-2.5 text-right whitespace-nowrap tabular-nums",
                r.danger && "text-danger",
              )}
            >
              {r.value}
            </td>
            <td className="border border-line px-3 py-2.5">
              <span className="block text-xs font-medium tabular-nums">{pct(r.rate)}</span>
              {r.rate !== null && (
                <span className="mt-1 block h-1.5 rounded-full bg-primary-100" aria-hidden>
                  <span
                    className="block h-full rounded-full bg-primary-500"
                    style={{ width: `${Math.max(0, Math.min(100, r.rate))}%` }}
                  />
                </span>
              )}
            </td>
          </tr>
        ))}
      </tbody>
    </table>
  );
}
