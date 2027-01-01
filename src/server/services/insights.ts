import "server-only";
import { colomboDateTime } from "@/lib/dates";
import { NOT_RECORDED, SOURCE_GROUPS } from "@/lib/insights";
import { fromCents, toCents } from "@/lib/money";
import { prisma } from "@/server/db";
import { addMoney } from "@/server/finance-math";
import { collectionRate, countShare, moneyShare } from "@/server/insights-math";
import { multiplyByRate } from "@/server/payments-math";
import { currentRates } from "@/server/services/exchange-rates";
import { financeReport, financeYears } from "@/server/services/finance";
import { batchMoney, overdueBalances } from "@/server/services/payments";
import { colomboToday, daysUntil, OVERDUE_AGES, overdueAge } from "@/server/status";

/**
 * Insights (FR-2.7). Money comes from the payments and finance services, so the
 * figures agree with the dashboard, All payments and Finance. Registrations,
 * enrolments, sources and margins belong to the chosen year; collection and
 * overdue are as of today. Archived courses and batches are left out.
 */

/**
 * Years with anything to show, newest first, always with this year. `current` is
 * the one to open on: early in January, before any activity, that is last year.
 */
export async function insightYears() {
  const [money, rows] = await Promise.all([
    financeYears(),
    prisma.$queryRaw<{ y: number }[]>`
      SELECT DISTINCT EXTRACT(YEAR FROM x.t AT TIME ZONE 'Asia/Colombo')::int AS y FROM (
        SELECT batch_id, created_at AS t FROM registrations WHERE archived_at IS NULL
        UNION ALL SELECT batch_id, created_at FROM enrolments WHERE archived_at IS NULL
      ) x
      JOIN batches b ON b.id = x.batch_id AND b.archived_at IS NULL
      JOIN courses c ON c.id = b.course_id AND c.archived_at IS NULL`,
  ]);
  const active = rows.map((r) => r.y);
  return {
    years: [...new Set([...money, ...active])].sort((a, b) => b - a),
    current: active.length ? Math.max(...active) : colomboToday().getUTCFullYear(),
  };
}

export async function insightCourses() {
  // Oldest first: a new course never changes the colour of the others.
  return prisma.course.findMany({
    where: { archivedAt: null },
    orderBy: [{ createdAt: "asc" }, { id: "asc" }],
    select: { id: true, name: true, code: true, currency: true },
  });
}

interface CountRow {
  year: number;
  month: number;
  course_id: string;
  kind: "enrolled" | "new" | "approved" | "rejected";
  n: number;
}

/** Enrolments and registrations per Sri Lanka month and course, for a year and the one before. */
function monthlyCounts(year: number, courseId: string | null) {
  const from = colomboDateTime(`${year - 1}-01-01`, "00:00")!;
  const to = colomboDateTime(`${year + 1}-01-01`, "00:00")!;
  return prisma.$queryRaw<CountRow[]>`
    SELECT EXTRACT(YEAR FROM x.t)::int AS year, EXTRACT(MONTH FROM x.t)::int AS month,
           b.course_id, x.kind, COUNT(*)::int AS n
      FROM (
        SELECT batch_id, created_at AT TIME ZONE 'Asia/Colombo' AS t, 'enrolled' AS kind
          FROM enrolments
         WHERE archived_at IS NULL AND created_at >= ${from} AND created_at < ${to}
        UNION ALL
        SELECT batch_id, created_at AT TIME ZONE 'Asia/Colombo', status::text
          FROM registrations
         WHERE archived_at IS NULL AND created_at >= ${from} AND created_at < ${to}
      ) x
      JOIN batches b ON b.id = x.batch_id AND b.archived_at IS NULL
      JOIN courses c ON c.id = b.course_id AND c.archived_at IS NULL
     WHERE ${courseId}::uuid IS NULL OR b.course_id = ${courseId}::uuid
     GROUP BY 1, 2, 3, 4`;
}

/** New students of the year, and the year's income (as in Finance), by "heard about ACL from". */
async function sourceRows(year: number, courseId: string | null) {
  const from = colomboDateTime(`${year}-01-01`, "00:00")!;
  const to = colomboDateTime(`${year + 1}-01-01`, "00:00")!;
  const dayFrom = new Date(Date.UTC(year, 0, 1));
  const dayTo = new Date(Date.UTC(year + 1, 0, 1));
  const rows = await prisma.$queryRaw<{ source: string; students: number; income: string }[]>`
    WITH en AS (
      SELECT e.id, e.student_id, e.created_at,
             COALESCE(NULLIF(TRIM(s.heard_from), ''), ${NOT_RECORDED}) AS source
        FROM enrolments e
        JOIN students s ON s.id = e.student_id
        JOIN batches b ON b.id = e.batch_id AND b.archived_at IS NULL
       WHERE e.archived_at IS NULL
         AND (${courseId}::uuid IS NULL OR b.course_id = ${courseId}::uuid)
    ), money AS (
      SELECT enrolment_id, amount_lkr AS lkr FROM payments
       WHERE status = 'confirmed' AND archived_at IS NULL
         AND paid_on >= ${dayFrom} AND paid_on < ${dayTo}
      UNION ALL
      SELECT enrolment_id, -amount_lkr FROM refunds
       WHERE archived_at IS NULL AND refunded_on >= ${dayFrom} AND refunded_on < ${dayTo}
    ), counted AS (
      SELECT source, COUNT(DISTINCT student_id)::int AS students FROM en
       WHERE created_at >= ${from} AND created_at < ${to} GROUP BY source
    ), earned AS (
      SELECT en.source, SUM(money.lkr) AS income FROM money
        JOIN en ON en.id = money.enrolment_id GROUP BY en.source
    )
    SELECT source, COALESCE(c.students, 0) AS students, COALESCE(e.income, 0)::text AS income
      FROM counted c FULL JOIN earned e USING (source)`;
  return rows
    .map((r) => ({ ...r, income: fromCents(toCents(r.income)) }))
    .sort((a, b) => b.students - a.students || a.source.localeCompare(b.source));
}

export async function insightsReport(year: number, courseId?: string) {
  const today = colomboToday();
  const only = courseId ?? null;
  const [allCourses, counts, sources, money, rates, overdue, finance] = await Promise.all([
    insightCourses(),
    monthlyCounts(year, only),
    sourceRows(year, only),
    batchMoney({ courseId }),
    currentRates(),
    overdueBalances(today, courseId),
    financeReport(year, undefined, courseId),
  ]);
  const courses = courseId ? allCourses.filter((c) => c.id === courseId) : allCourses;
  const batches = await prisma.batch.findMany({
    where: { id: { in: money.map((m) => m.batchId) } },
    select: { id: true, code: true },
  });

  const missingRates = new Set<string>();
  /** At today's rate, as on the dashboard (FR-2.2). Null, and reported, without a rate. */
  const lkr = (amount: string, currency: string) => {
    if (currency === "LKR") return amount;
    const rate = rates.find((r) => r.currency === currency)?.rate;
    if (rate) return multiplyByRate(amount, rate);
    missingRates.add(currency);
    return null;
  };

  // Collection, today.
  const collection = money
    .flatMap((m) => {
      const course = courses.find((c) => c.id === m.courseId);
      const fee = course && lkr(m.net, course.currency);
      const outstanding = course && lkr(m.outstanding, course.currency);
      if (!course || !fee || !outstanding || toCents(fee) === 0n) return [];
      return [
        {
          batchId: m.batchId,
          courseId: m.courseId,
          name: `${course.code} ${batches.find((b) => b.id === m.batchId)?.code ?? ""}`.trim(),
          students: m.students,
          fee,
          outstanding,
          collected: fromCents(toCents(fee) - toCents(outstanding)),
          rate: collectionRate(fee, outstanding),
        },
      ];
    })
    .sort((a, b) => (toCents(b.outstanding) > toCents(a.outstanding) ? 1 : -1));
  const fee = addMoney(collection.map((c) => c.fee));
  const outstanding = addMoney(collection.map((c) => c.outstanding));

  // Overdue, today.
  const late = overdue.flatMap((o) => {
    const balanceLkr = lkr(o.balance, o.currency);
    const age = overdueAge(o.dueDate, today);
    return balanceLkr && age
      ? [{ ...o, balanceLkr, age, daysLate: -daysUntil(o.dueDate, today) }]
      : [];
  });

  // Registrations and enrolments, this year and last.
  const count = (kinds: CountRow["kind"][], y: number, month?: number, course?: string) =>
    counts
      .filter(
        (r) =>
          r.year === y &&
          kinds.includes(r.kind) &&
          (!month || r.month === month) &&
          (!course || r.course_id === course),
      )
      .reduce((n, r) => n + r.n, 0);
  const registered: CountRow["kind"][] = ["new", "approved", "rejected"];
  const thisYear = year === today.getUTCFullYear();
  const lastMonth = thisYear ? today.getUTCMonth() + 1 : 12;
  const approvals = (course?: string) => {
    const total = count(registered, year, undefined, course);
    const approved = count(["approved"], year, undefined, course);
    return {
      total,
      approved,
      rejected: count(["rejected"], year, undefined, course),
      waiting: count(["new"], year, undefined, course),
      rate: countShare(approved, total),
    };
  };

  const students = sources.reduce((n, s) => n + s.students, 0);
  const grouped = SOURCE_GROUPS.map((g) => ({
    key: g.key as string,
    label: g.label as string,
    students: sources
      .filter((s) => (g.sources as readonly string[]).includes(s.source))
      .reduce((n, s) => n + s.students, 0),
  }));
  const named = grouped.reduce((n, g) => n + g.students, 0);

  return {
    year,
    thisYear,
    /** The last month with data: this month in the current year, else December. */
    lastMonth,
    collection: { rows: collection, fee, outstanding, rate: collectionRate(fee, outstanding) },
    overdue: {
      total: addMoney(late.map((o) => o.balanceLkr)),
      students: new Set(late.map((o) => o.studentId)).size,
      ages: OVERDUE_AGES.map((age) => {
        const rows = late.filter((o) => o.age === age);
        return { age, count: rows.length, amount: addMoney(rows.map((o) => o.balanceLkr)) };
      }),
      rows: late,
    },
    approvals: {
      ...approvals(),
      byCourse: courses
        .map((c) => ({ courseId: c.id, name: c.name, code: c.code, ...approvals(c.id) }))
        .filter((c) => c.total > 0),
    },
    enrolments: {
      total: count(["enrolled"], year),
      /** This month against last month, or a past year against the year before it. */
      current: thisYear ? count(["enrolled"], year, lastMonth) : count(["enrolled"], year),
      previous: thisYear
        ? lastMonth === 1
          ? count(["enrolled"], year - 1, 12)
          : count(["enrolled"], year, lastMonth - 1)
        : count(["enrolled"], year - 1),
    },
    months: finance.months.map((m) => ({
      month: m.month,
      registrations: count(registered, year, m.month),
      enrolments: count(["enrolled"], year, m.month),
      byCourse: courses.map((c) => ({
        courseId: c.id,
        count: count(["enrolled"], year, m.month, c.id),
      })),
      income: m.income,
      expenses: m.expenses,
    })),
    /** Colour slots come from the unfiltered list, so a course keeps its colour. */
    courses: allCourses.flatMap((c, slot) =>
      courseId && c.id !== courseId ? [] : [{ id: c.id, name: c.name, code: c.code, slot }],
    ),
    sources: {
      students,
      rows: sources.map((s) => ({ ...s, share: countShare(s.students, students) })),
      groups: [...grouped, { key: "other", label: "All others", students: students - named }],
    },
    margin: {
      income: finance.totals.income,
      expenses: finance.totals.expenses,
      profit: finance.totals.profit,
      rate: moneyShare(finance.totals.profit, finance.totals.income),
      byCourse: finance.byCourse.map((c) => ({
        courseId: c.courseId,
        name: c.name,
        code: c.code,
        income: c.income,
        expenses: c.expenses,
        profit: c.profit,
        rate: moneyShare(c.profit, c.income),
      })),
    },
    estimated: courses.some((c) => c.currency !== "LKR"),
    missingRates: [...missingRates],
  };
}

export type InsightsReport = Awaited<ReturnType<typeof insightsReport>>;
