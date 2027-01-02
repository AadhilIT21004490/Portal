import "server-only";
import { TABLE_PAGE_SIZE, type SortOf } from "@/lib/table";
import type { Prisma } from "@/generated/prisma/client";
import type { RequestContext } from "@/server/auth/guards";
import { prisma, TX_OPTIONS } from "@/server/db";
import { EXPENSE_CATEGORIES } from "@/lib/finance";
import { fromCents, toCents } from "@/lib/money";
import { addMoney, financeFigures, type FinanceFigures } from "@/server/finance-math";
import { multiplyByRate } from "@/server/payments-math";
import { getTaxRatePercent } from "@/server/services/settings";
import { colomboToday } from "@/server/status";
import type { ExpenseEditInput, ExpenseInput } from "@/server/validation/finance";

/**
 * Finance (FR-8.1 to FR-8.4, FR-2.3). Income is confirmed payments in LKR at
 * their locked rates minus refunds (FR-8.2), by payment and refund date. Sums
 * run in SQL on NUMERIC columns (NFR-5.1); tax is estimated on positive profit
 * only (FR-8.3). Years are calendar years (Sri Lanka dates).
 */

export class FinanceError extends Error {}

export const EXPENSE_RECEIPT = "expense_receipt";

const EXPENSE_ORDER: Record<SortOf<"money">, Prisma.ExpenseOrderByWithRelationInput> = {
  newest: { date: "desc" },
  oldest: { date: "asc" },
  high: { amountLkr: "desc" },
  low: { amountLkr: "asc" },
};

const live = { archivedAt: null };

// ---------------------------------------------------------------------------
// Expenses (FR-8.1)
// ---------------------------------------------------------------------------

async function checkCourse(courseId: string | undefined) {
  if (!courseId) return null;
  const c = await prisma.course.findFirst({
    where: { id: courseId, ...live },
    select: { id: true },
  });
  if (!c) throw new FinanceError("Course not found");
  return c.id;
}

/** Record an expense. The rate and LKR value are locked from now on (NFR-5.2). */
export async function createExpense(ctx: RequestContext, input: ExpenseInput) {
  const rate = input.currency === "LKR" ? "1.000000" : input.rateToLkr!;
  return ctx.db.expense.create({
    data: {
      date: input.date,
      category: input.category,
      description: input.description,
      amount: input.amount,
      currency: input.currency,
      rateToLkr: rate,
      amountLkr: multiplyByRate(input.amount, rate),
      courseId: await checkCourse(input.courseId),
      method: input.method ?? null,
      note: input.note ?? null,
      recordedById: ctx.user.id,
    },
  });
}

async function liveExpense(id: string) {
  const e = await prisma.expense.findFirst({ where: { id, ...live } });
  if (!e) throw new FinanceError("Expense not found");
  return e;
}

/** Change an expense's details. Its money is locked: archive and re-enter to change it. */
export async function updateExpense(ctx: RequestContext, id: string, input: ExpenseEditInput) {
  await liveExpense(id);
  await ctx.db.expense.update({
    where: { id },
    data: {
      date: input.date,
      category: input.category,
      description: input.description,
      courseId: await checkCourse(input.courseId),
      method: input.method ?? null,
      note: input.note ?? null,
    },
  });
}

/** Archive an expense and its receipts (NFR-5.3). */
export async function archiveExpense(ctx: RequestContext, id: string) {
  await liveExpense(id);
  const now = new Date();
  await ctx.db.$transaction(async (tx) => {
    await tx.expense.update({ where: { id }, data: { archivedAt: now } });
    await tx.file.updateMany({
      where: { ownerType: EXPENSE_RECEIPT, ownerId: id, ...live },
      data: { archivedAt: now },
    });
  }, TX_OPTIONS);
}

export async function archiveExpenseReceipt(ctx: RequestContext, id: string, fileId: string) {
  await liveExpense(id);
  const f = await prisma.file.findFirst({
    where: { id: fileId, ownerType: EXPENSE_RECEIPT, ownerId: id, ...live },
    select: { id: true },
  });
  if (!f) throw new FinanceError("File not found");
  await ctx.db.file.update({ where: { id: fileId }, data: { archivedAt: new Date() } });
}

export interface ExpenseFilters {
  year: number;
  month?: number;
  category?: string;
  /** A course id, or "general" for expenses with no course. */
  course?: string;
  /** Description or note. */
  q?: string;
  sort?: SortOf<"money">;
  page?: number;
  /** Exports ask for more rows than a screen page. */
  pageSize?: number;
}

function period(year: number, month?: number) {
  const from = new Date(Date.UTC(year, month ? month - 1 : 0, 1));
  const to = month ? new Date(Date.UTC(year, month, 1)) : new Date(Date.UTC(year + 1, 0, 1));
  return { from, to };
}

function expenseWhere(f: ExpenseFilters): Prisma.ExpenseWhereInput {
  const { from, to } = period(f.year, f.month);
  return {
    ...live,
    date: { gte: from, lt: to },
    ...(f.category ? { category: f.category } : {}),
    ...(f.course === "general" ? { courseId: null } : f.course ? { courseId: f.course } : {}),
    ...(f.q
      ? {
          OR: [
            { description: { contains: f.q, mode: "insensitive" } },
            { note: { contains: f.q, mode: "insensitive" } },
          ],
        }
      : {}),
  };
}

export async function listExpenses(f: ExpenseFilters) {
  const where = expenseWhere(f);
  const page = Math.max(1, f.page ?? 1);
  const [rows, total, sum] = await Promise.all([
    prisma.expense.findMany({
      where,
      orderBy: [EXPENSE_ORDER[f.sort ?? "newest"], { createdAt: "desc" }, { id: "asc" }],
      skip: (page - 1) * (f.pageSize ?? TABLE_PAGE_SIZE),
      take: f.pageSize ?? TABLE_PAGE_SIZE,
      include: {
        course: { select: { id: true, name: true, code: true } },
        recordedBy: { select: { name: true } },
      },
    }),
    prisma.expense.count({ where }),
    prisma.expense.aggregate({ where, _sum: { amountLkr: true } }),
  ]);
  const files = rows.length
    ? await prisma.file.findMany({
        where: {
          ownerType: EXPENSE_RECEIPT,
          ownerId: { in: rows.map((r) => r.id) },
          status: "ready",
          ...live,
        },
        orderBy: { createdAt: "asc" },
        select: { id: true, ownerId: true, name: true, size: true },
      })
    : [];
  return {
    rows: rows.map((r) => ({
      ...r,
      receipts: files.filter((x) => x.ownerId === r.id),
    })),
    total,
    page,
    totalLkr: fromCents(toCents((sum._sum.amountLkr ?? "0").toString())),
  };
}
export type ExpenseRow = Awaited<ReturnType<typeof listExpenses>>["rows"][number];

// ---------------------------------------------------------------------------
// Reports (FR-8.2, FR-8.3, FR-2.3)
// ---------------------------------------------------------------------------

/** Years with any payment, refund or expense, newest first, always with this year. */
export async function financeYears() {
  const rows = await prisma.$queryRaw<{ y: number }[]>`
    SELECT DISTINCT EXTRACT(YEAR FROM d)::int AS y FROM (
      SELECT paid_on AS d FROM payments WHERE archived_at IS NULL AND status = 'confirmed'
      UNION ALL SELECT refunded_on FROM refunds WHERE archived_at IS NULL
      UNION ALL SELECT date FROM expenses WHERE archived_at IS NULL
    ) x`;
  const thisYear = colomboToday().getUTCFullYear();
  return [...new Set([thisYear, ...rows.map((r) => r.y)])].sort((a, b) => b - a);
}

interface Raw {
  month: number;
  course_id: string | null;
  kind: "received" | "refunded" | "expenses";
  category: string | null;
  total: string;
}

/**
 * Every LKR figure of one year, summed in SQL by month, course, kind and
 * (for expenses) category. Payments and refunds count while their enrolment
 * and batch are live (as on All payments); expenses while live.
 */
async function yearSums(year: number): Promise<Raw[]> {
  const { from, to } = period(year);
  return prisma.$queryRaw<Raw[]>`
    SELECT month, course_id, kind, category, SUM(amount)::text AS total FROM (
      SELECT EXTRACT(MONTH FROM p.paid_on)::int AS month, b.course_id, 'received' AS kind,
             NULL::text AS category, p.amount_lkr AS amount
        FROM payments p
        JOIN enrolments en ON en.id = p.enrolment_id AND en.archived_at IS NULL
        JOIN batches b ON b.id = en.batch_id AND b.archived_at IS NULL
       WHERE p.status = 'confirmed' AND p.archived_at IS NULL
         AND p.paid_on >= ${from} AND p.paid_on < ${to}
      UNION ALL
      SELECT EXTRACT(MONTH FROM r.refunded_on)::int, b.course_id, 'refunded', NULL, r.amount_lkr
        FROM refunds r
        JOIN enrolments en ON en.id = r.enrolment_id AND en.archived_at IS NULL
        JOIN batches b ON b.id = en.batch_id AND b.archived_at IS NULL
       WHERE r.archived_at IS NULL AND r.refunded_on >= ${from} AND r.refunded_on < ${to}
      UNION ALL
      SELECT EXTRACT(MONTH FROM e.date)::int, e.course_id, 'expenses', e.category, e.amount_lkr
        FROM expenses e
       WHERE e.archived_at IS NULL AND e.date >= ${from} AND e.date < ${to}
    ) x GROUP BY month, course_id, kind, category`;
}

function lineOf(rows: Raw[]) {
  const sum = (kind: Raw["kind"]) =>
    addMoney(rows.filter((r) => r.kind === kind).map((r) => r.total));
  return { received: sum("received"), refunded: sum("refunded"), expenses: sum("expenses") };
}

export interface FinanceReport {
  year: number;
  month: number | null;
  taxPercent: string | null;
  /** The year, or the chosen month. */
  totals: FinanceFigures;
  /** Every month of the year (tax per month on that month's positive profit). */
  months: (FinanceFigures & { month: number })[];
  byCategory: { category: string; amount: string }[];
  byCourse: (FinanceFigures & { courseId: string | null; name: string; code: string })[];
}

/** FR-8.2, FR-8.3: the finance report for a year, optionally narrowed to one month or one course. */
export async function financeReport(
  year: number,
  month?: number,
  courseId?: string,
): Promise<FinanceReport> {
  const [all, taxPercent] = await Promise.all([yearSums(year), getTaxRatePercent()]);
  const rows = courseId ? all.filter((r) => r.course_id === courseId) : all;
  const inPeriod = month ? rows.filter((r) => r.month === month) : rows;
  const courseIds = [...new Set(inPeriod.map((r) => r.course_id).filter((c): c is string => !!c))];
  const courses = courseIds.length
    ? await prisma.course.findMany({
        where: { id: { in: courseIds } },
        select: { id: true, name: true, code: true },
      })
    : [];

  const byCourse = [
    ...courses
      .sort((a, b) => a.name.localeCompare(b.name))
      .map((c) => ({ courseId: c.id as string | null, name: c.name, code: c.code })),
    { courseId: null, name: "General", code: "" },
  ]
    .map((c) => ({
      ...c,
      ...financeFigures(lineOf(inPeriod.filter((r) => r.course_id === c.courseId)), taxPercent),
    }))
    .filter((c) => c.courseId || toCents(c.expenses) !== 0n);

  const byCategory = EXPENSE_CATEGORIES.map((category) => ({
    category: category as string,
    amount: addMoney(
      inPeriod.filter((r) => r.kind === "expenses" && r.category === category).map((r) => r.total),
    ),
  }));
  // Categories no longer on the list still count.
  for (const r of inPeriod)
    if (r.kind === "expenses" && r.category && !byCategory.some((c) => c.category === r.category))
      byCategory.push({
        category: r.category,
        amount: addMoney(
          inPeriod
            .filter((x) => x.kind === "expenses" && x.category === r.category)
            .map((x) => x.total),
        ),
      });

  return {
    year,
    month: month ?? null,
    taxPercent,
    totals: financeFigures(lineOf(inPeriod), taxPercent),
    months: Array.from({ length: 12 }, (_, i) => ({
      month: i + 1,
      ...financeFigures(lineOf(rows.filter((r) => r.month === i + 1)), taxPercent),
    })),
    byCategory: byCategory.filter((c) => toCents(c.amount) !== 0n),
    byCourse,
  };
}

/** FR-2.3: the year's figures for the dashboard. */
export async function financeSummary(year = colomboToday().getUTCFullYear()) {
  const r = await financeReport(year);
  return { year, taxPercent: r.taxPercent, ...r.totals };
}
