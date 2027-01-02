import { z } from "zod";
import { prisma } from "@/server/db";
import { fileSlug, type Cell } from "@/server/exports";
import { isLocked } from "@/server/auth/lockout";
import { listAdmins } from "@/server/services/admin-users";
import { batchAssessmentGrid } from "@/server/services/assessments";
import { coursesWithBatches } from "@/server/services/courses";
import { currentRates, rateHistory } from "@/server/services/exchange-rates";
import { financeYears, listExpenses } from "@/server/services/finance";
import { sessionCandidates } from "@/server/services/mocks";
import {
  batchMoney,
  listPayments,
  listRefunds,
  monthCourseMatrix,
  paymentYears,
  type PaymentFilters,
} from "@/server/services/payments";
import { insightCourses, insightsReport, insightYears } from "@/server/services/insights";
import { auditWhere } from "@/server/services/audit-list";
import { listRegistrations } from "@/server/services/registrations";
import { batchStudents, searchStudents, studentProfile } from "@/server/services/students";
import type { Sheet, SheetColumn } from "@/server/xlsx";
import { EXPENSE_CATEGORIES } from "@/lib/finance";
import { MONTHS, formatDate, formatDateTime, formatDay } from "@/lib/dates";
import { MOCK_STATUS_LABEL, VERDICT_LABEL } from "@/lib/mocks";
import { fromCents, toCents } from "@/lib/money";
import { readQuery, readSort } from "@/lib/table";
import { PAYMENT_SOURCE_LABEL, PAYMENT_STATUS_LABEL } from "@/lib/payments";

/**
 * Excel exports of the admin tables (FR-4.6). Each one reads the same service
 * and filters as its page, but every row rather than one screen page. The
 * route (/api/exports/table/[table]) guards, audits and writes the workbook.
 */

export interface TableExport {
  /** File name without extension. */
  file: string;
  /** Audit entity and id. */
  entity: string;
  entityId?: string | null;
  sheets: Sheet[];
}

type Builder = (sp: URLSearchParams) => Promise<TableExport | null>;

/** The most rows one export reads from a list (newest or first in page order). */
export const EXPORT_MAX_ROWS = 10_000;

const UUID = /^[0-9a-f-]{36}$/i;
const uuidParam = (sp: URLSearchParams, key: string) => {
  const v = sp.get(key);
  return v && UUID.test(v) ? v : undefined;
};
const monthParam = (sp: URLSearchParams) => {
  const m = Number(sp.get("month"));
  return m >= 1 && m <= 12 ? m : undefined;
};
const today = () => formatDate(new Date()).replace(/ /g, "-");
/** q and sort of the money lists. */
const searchAndSort = (sp: URLSearchParams) => ({
  q: readQuery(sp.get("q")),
  sort: readSort("money", sp.get("sort"), "newest"),
});
const yesNo = (v: boolean) => (v ? "Yes" : "No");
const money = (header: string): SheetColumn => ({ header, kind: "money" });
const text = (header: string, width?: number): SheetColumn => ({ header, width });
const str = (v: { toString(): string } | null | undefined) => (v == null ? null : v.toString());

async function liveBatch(sp: URLSearchParams) {
  const id = uuidParam(sp, "batch");
  if (!id) return null;
  return prisma.batch.findFirst({
    where: { id, archivedAt: null, course: { archivedAt: null } },
    include: { course: true },
  });
}

// ---------------------------------------------------------------------------
// Lists
// ---------------------------------------------------------------------------

/** /admin/students (FR-4.4): q, sort, course. */
const students: Builder = async (sp) => {
  const q = readQuery(sp.get("q"));
  const sort = readSort("students", sp.get("sort"), "name");
  const courseId = uuidParam(sp, "course");
  const { rows } = await searchStudents({ q, sort, courseId, pageSize: EXPORT_MAX_ROWS });
  return {
    file: `acl-students-${today()}`,
    entity: "Student",
    sheets: [
      {
        name: "Students",
        columns: [
          text("Name", 28),
          text("Email", 30),
          text("WhatsApp", 18),
          text("City"),
          text("Country"),
          text("Courses", 40),
          text("Can sign in", 12),
        ],
        rows: rows.map((r) => [
          r.fullName,
          r.email,
          r.whatsapp,
          r.city,
          r.country,
          r.enrolments.map((e) => `${e.batch.course.code} · ${e.batch.code}`).join("; "),
          yesNo(r.user.active),
        ]),
      },
    ],
  };
};

const REG_STATUSES = ["new", "approved", "rejected"] as const;
/** A text answer from the stored registration form. */
const answer = (answers: unknown, key: string) => {
  const v = (answers as Record<string, unknown> | null)?.[key];
  return typeof v === "string" ? v : null;
};
const REG_LABEL = { new: "New", approved: "Approved", rejected: "Rejected" } as const;

/** /admin/registrations (FR-12.1): status. */
const registrations: Builder = async (sp) => {
  const s = sp.get("status");
  const status = REG_STATUSES.find((x) => x === s) ?? "new";
  const { rows } = await listRegistrations(status, {
    q: readQuery(sp.get("q")),
    sort: readSort("registrations", sp.get("sort"), status === "new" ? "oldest" : "newest"),
    pageSize: EXPORT_MAX_ROWS,
  });
  return {
    file: `acl-registrations-${status}-${today()}`,
    entity: "Registration",
    sheets: [
      {
        name: `${REG_LABEL[status]} registrations`,
        columns: [
          text("Name", 28),
          text("Email", 30),
          text("WhatsApp", 18),
          text("Course", 34),
          text("Batch / session", 16),
          text("Received"),
          text("Status", 12),
          text("Reject reason", 30),
        ],
        rows: rows.map((r) => [
          r.fullName,
          r.email,
          answer(r.answers, "whatsapp"),
          r.course.name,
          r.batch.code,
          formatDateTime(r.createdAt),
          REG_LABEL[r.status],
          r.rejectReason,
        ]),
      },
    ],
  };
};

/** /admin/refunds (FR-4.5): year or "all". */
const refunds: Builder = async (sp) => {
  const years = await paymentYears();
  const y = sp.get("year");
  const year = y === "all" ? undefined : years.includes(Number(y)) ? Number(y) : years[0];
  const { rows, totalLkr } = await listRefunds({
    year,
    ...searchAndSort(sp),
    pageSize: EXPORT_MAX_ROWS,
  });
  return {
    file: `acl-refunds-${year ?? "all-years"}`,
    entity: "Refund",
    sheets: [
      {
        name: `Refunds ${year ?? "all years"}`,
        columns: [
          text("Student", 28),
          text("Email", 30),
          text("WhatsApp", 18),
          text("Course", 34),
          text("Batch / session", 16),
          text("Refunded on", 14),
          money("Amount"),
          text("Currency", 10),
          money("LKR"),
          text("Reason", 40),
          text("Recorded by"),
        ],
        rows: rows.map((r) => [
          r.enrolment.student.fullName,
          r.enrolment.student.email,
          r.enrolment.student.whatsapp,
          r.enrolment.batch.course.name,
          r.enrolment.batch.code,
          formatDay(r.refundedOn),
          str(r.amount),
          r.currency,
          str(r.amountLkr),
          r.reason,
          r.recordedBy.name,
        ]),
        totals: ["Total", "", "", "", "", "", "", "", totalLkr, "", ""],
      },
    ],
  };
};

const PAYMENT_STATUSES = ["confirmed", "pending", "rejected"] as const;

const paymentColumns = (withCourse: boolean): SheetColumn[] => [
  text("Student", 28),
  ...(withCourse ? [text("Course", 14), text("Batch / session", 16)] : []),
  text("Paid on", 14),
  money("Amount"),
  text("Currency", 10),
  { header: "Rate to LKR", kind: "rate" },
  money("LKR (confirmed)"),
  text("Method", 24),
  text("From", 16),
  text("Status", 16),
  text("Note", 30),
];

type PaymentRow = Awaited<ReturnType<typeof listPayments>>["rows"][number];
const paymentRow = (p: PaymentRow, withCourse: boolean): Cell[] => [
  p.enrolment.student.fullName,
  ...(withCourse ? [p.enrolment.batch.course.code, p.enrolment.batch.code] : []),
  formatDay(p.paidOn),
  str(p.amount),
  p.currency,
  p.rateToLkr.toFixed(6),
  p.status === "confirmed" ? str(p.amountLkr) : null,
  [p.method, p.bankName, p.receiptNo && `No. ${p.receiptNo}`].filter(Boolean).join(" · "),
  PAYMENT_SOURCE_LABEL[p.source],
  PAYMENT_STATUS_LABEL[p.status],
  p.reviewNote,
];

/** /admin/payments (FR-7.6, FR-7.7): year, month, course, batch, status. */
const payments: Builder = async (sp) => {
  const years = await paymentYears();
  const year = years.includes(Number(sp.get("year"))) ? Number(sp.get("year")) : years[0]!;
  const s = sp.get("status");
  const f: PaymentFilters = {
    year,
    month: monthParam(sp),
    courseId: uuidParam(sp, "course"),
    batchId: uuidParam(sp, "batch"),
    status: PAYMENT_STATUSES.find((x) => x === s),
    ...searchAndSort(sp),
    pageSize: EXPORT_MAX_ROWS,
  };
  const [list, matrix, byBatch, courses] = await Promise.all([
    listPayments(f),
    monthCourseMatrix(year),
    batchMoney(),
    coursesWithBatches(),
  ]);
  const t = list.totals;
  const lkrCol = 7;
  const totals: Cell[] = Array(paymentColumns(true).length).fill("");
  totals[0] = "Received (confirmed)";
  totals[lkrCol] = t.receivedLkr;

  const cell = (m: number, c: string) =>
    matrix.find((x) => x.month === m && x.courseId === c)?.lkr ?? null;
  // Matrix totals are summed in cents from the exact strings (NFR-5.1).
  const sumOf = (list: { lkr: string }[]) =>
    fromCents(list.reduce<bigint>((a, x) => a + toCents(x.lkr), 0n));

  return {
    file: `acl-payments-${year}${f.month ? `-${String(f.month).padStart(2, "0")}` : ""}`,
    entity: "Payment",
    sheets: [
      {
        name: `Payments ${f.month ? `${MONTHS[f.month - 1]} ` : ""}${year}`,
        columns: paymentColumns(true),
        rows: list.rows.map((p) => paymentRow(p, true)),
        totals,
      },
      {
        name: `LKR by month ${year}`,
        columns: [text("Month", 12), ...courses.map((c) => money(c.code)), money("Total")],
        rows: MONTHS.map((m, i) => [
          m,
          ...courses.map((c) => cell(i + 1, c.id)),
          sumOf(matrix.filter((x) => x.month === i + 1)),
        ]),
        totals: [
          String(year),
          ...courses.map((c) => sumOf(matrix.filter((x) => x.courseId === c.id))),
          sumOf(matrix),
        ],
      },
      {
        name: "By course and batch",
        columns: [
          text("Course", 34),
          text("Batch / session", 16),
          text("Currency", 10),
          { header: "Students", kind: "number" },
          money("Fee"),
          money("Paid"),
          money("Outstanding"),
        ],
        rows: courses.flatMap((c) =>
          c.batches.map((b) => {
            const r = byBatch.find((x) => x.batchId === b.id);
            return [
              c.name,
              b.code,
              c.currency,
              r?.students ?? 0,
              r?.net ?? "0.00",
              r?.paid ?? "0.00",
              r?.outstanding ?? "0.00",
            ];
          }),
        ),
      },
    ],
  };
};

/** /admin/expenses (FR-8.1): year, month, category, course ("general" for none). */
const expenses: Builder = async (sp) => {
  const years = await financeYears();
  const year = years.includes(Number(sp.get("year"))) ? Number(sp.get("year")) : years[0]!;
  const month = monthParam(sp);
  const c = sp.get("category");
  const category = EXPENSE_CATEGORIES.find((x) => x === c);
  const course = sp.get("course") === "general" ? "general" : uuidParam(sp, "course");
  const list = await listExpenses({
    year,
    month,
    category,
    course,
    ...searchAndSort(sp),
    pageSize: EXPORT_MAX_ROWS,
  });
  return {
    file: `acl-expenses-${year}${month ? `-${String(month).padStart(2, "0")}` : ""}`,
    entity: "Expense",
    sheets: [
      {
        name: `Expenses ${month ? `${MONTHS[month - 1]} ` : ""}${year}`,
        columns: [
          text("Description", 34),
          text("Date", 14),
          text("Category", 20),
          text("Course", 14),
          money("Amount"),
          text("Currency", 10),
          { header: "Rate to LKR", kind: "rate" },
          money("LKR"),
          text("Paid by", 16),
          text("Note", 30),
          text("Recorded by"),
        ],
        rows: list.rows.map((e) => [
          e.description,
          formatDay(e.date),
          e.category,
          e.course ? e.course.code : "General",
          str(e.amount),
          e.currency,
          e.rateToLkr.toFixed(6),
          str(e.amountLkr),
          e.method,
          e.note,
          e.recordedBy?.name,
        ]),
        totals: ["Total", "", "", "", "", "", "", list.totalLkr, "", "", ""],
      },
    ],
  };
};

/** /admin/users (FR-1.4). */
const admins: Builder = async () => {
  const now = new Date();
  const rows = await listAdmins();
  return {
    file: `acl-admin-users-${today()}`,
    entity: "User",
    sheets: [
      {
        name: "Admin users",
        columns: [
          text("Name", 24),
          text("Email", 30),
          text("Phone", 18),
          text("Status", 12),
          text("Locked", 10),
          text("Two-factor", 12),
          text("Last sign-in"),
        ],
        rows: rows.map((a) => [
          a.name,
          a.email,
          a.phone,
          !a.active ? "Inactive" : !a.passwordHash ? "Invited" : "Active",
          yesNo(isLocked(a.lockedUntil, now)),
          a.totpEnabledAt ? "On" : "Not set up",
          a.lastLoginAt ? formatDateTime(a.lastLoginAt) : "Never",
        ]),
      },
    ],
  };
};

/** /admin/settings/exchange-rates (FR-14.1): current rates and the full history. */
const exchangeRates: Builder = async () => {
  const [current, history] = await Promise.all([currentRates(), rateHistory(EXPORT_MAX_ROWS)]);
  return {
    file: `acl-exchange-rates-${today()}`,
    entity: "ExchangeRate",
    sheets: [
      {
        name: "Current rates",
        columns: [
          text("Currency", 10),
          { header: "1 unit in LKR", kind: "rate" },
          text("Since", 14),
          text("Updates", 12),
        ],
        rows: current.map((r) => [
          r.currency,
          r.rate ?? "Not set",
          r.effectiveFrom ? formatDate(r.effectiveFrom, "UTC") : null,
          r.automatic ? "Automatic" : "Manual",
        ]),
      },
      {
        name: "Rate history",
        columns: [
          text("Effective from", 14),
          text("Currency", 10),
          { header: "Rate to LKR", kind: "rate" },
          text("Entered", 14),
          text("Source", 12),
        ],
        rows: history.map((r) => [
          formatDate(r.effectiveFrom, "UTC"),
          r.currency,
          r.rate,
          formatDate(r.createdAt),
          r.source === "automatic" ? "Automatic" : "Manual",
        ]),
      },
    ],
  };
};

const AUDIT_ENTITIES = ["User", "Setting", "ExchangeRate", "File"];
/** Excel's limit on the characters in one cell. */
const CELL_MAX = 32_000;
const json = (v: unknown) => (v == null ? null : JSON.stringify(v).slice(0, CELL_MAX));

/** /admin/audit (NFR-7.1): entity. Newest first, up to EXPORT_MAX_ROWS entries. */
const audit: Builder = async (sp) => {
  const e = sp.get("entity");
  const entity = AUDIT_ENTITIES.find((x) => x === e);
  const sort = readSort("audit", sp.get("sort"), "newest");
  const rows = await prisma.auditLog.findMany({
    where: auditWhere(entity, readQuery(sp.get("q"))),
    orderBy: { createdAt: sort === "oldest" ? "asc" : "desc" },
    take: EXPORT_MAX_ROWS,
    include: { actor: { select: { name: true, email: true } } },
  });
  return {
    file: `acl-audit-log${entity ? `-${entity}` : ""}-${today()}`,
    entity: "AuditLog",
    sheets: [
      {
        name: "Audit log",
        columns: [
          text("When"),
          text("Action", 18),
          text("Record type", 14),
          text("Record id", 38),
          text("By", 22),
          text("By email", 28),
          text("IP", 16),
          text("Before", 50),
          text("After", 50),
        ],
        rows: rows.map((r) => [
          formatDateTime(r.createdAt),
          r.action.replace(/_/g, " "),
          r.entity,
          r.entityId,
          r.actor?.name ?? "system",
          r.actor?.email,
          r.ip,
          json(r.before),
          json(r.after),
        ]),
      },
    ],
  };
};

// ---------------------------------------------------------------------------
// Batch workspace (batch=<id>)
// ---------------------------------------------------------------------------

/** Batch Payments page (FR-7.1 to FR-7.7): balances by student and every payment. */
const batchPayments: Builder = async (sp) => {
  const batch = await liveBatch(sp);
  if (!batch) return null;
  const cur = batch.course.currency;
  const [students, list] = await Promise.all([
    batchStudents(batch.id),
    listPayments({ batchId: batch.id, pageSize: EXPORT_MAX_ROWS }),
  ]);
  return {
    file: `${fileSlug(batch.course.code)}-${fileSlug(batch.code)}-payments`,
    entity: "Batch",
    entityId: batch.id,
    sheets: [
      {
        name: "Balances",
        columns: [
          text("Name", 28),
          money(`Fee (${cur})`),
          money(`Paid (${cur})`),
          money(`Balance (${cur})`),
          text("Due by", 14),
          text("Status", 12),
        ],
        rows: students.rows.map((r) => [
          r.name,
          r.net,
          r.paid,
          r.balance,
          r.dueDate ? formatDay(r.dueDate) : null,
          r.status,
        ]),
        totals: [
          "Totals",
          students.totals.net,
          students.totals.paid,
          students.totals.balance,
          "",
          "",
        ],
      },
      {
        name: "Payments",
        columns: paymentColumns(false),
        rows: list.rows.map((p) => paymentRow(p, false)),
      },
    ],
  };
};

/** Batch Assessments page (FR-11.2): each student's status and mark per module. */
const assessments: Builder = async (sp) => {
  const batch = await liveBatch(sp);
  if (!batch || !batch.course.hasAssessments || batch.course.grouping !== "batch") return null;
  const grid = await batchAssessmentGrid(batch.id);
  return {
    file: `${fileSlug(batch.course.code)}-${fileSlug(batch.code)}-assessments`,
    entity: "Batch",
    entityId: batch.id,
    sheets: [
      {
        name: "Assessments",
        columns: [
          text("Student", 28),
          ...grid.assessments.flatMap((a) => [
            text(`Module ${a.moduleNo} status`, 16),
            text(`Module ${a.moduleNo} mark`, 14),
          ]),
        ],
        rows: grid.students.map((s) => [
          s.name,
          ...s.cells.flatMap((c, i) => [
            `${c.status}${c.late ? " (late)" : ""}`,
            c.current?.markedAt && c.current.mark != null
              ? `${c.current.mark} / ${grid.assessments[i]!.totalMarks}`
              : null,
          ]),
        ]),
      },
    ],
  };
};

/** Session Interview reports page (FR-10.4, FR-10.7): one row per mock. */
const mockReports: Builder = async (sp) => {
  const batch = await liveBatch(sp);
  if (!batch || batch.course.grouping !== "session") return null;
  const candidates = await sessionCandidates(batch.id);
  return {
    file: `${fileSlug(batch.course.code)}-${fileSlug(batch.code)}-mock-reports`,
    entity: "Batch",
    entityId: batch.id,
    sheets: [
      {
        name: "Mocks",
        columns: [
          text("Candidate", 28),
          text("Email", 30),
          text("Mock", 8),
          text("Date (Sri Lanka)"),
          text("Interviewer", 20),
          text("Mock status", 14),
          text("Report", 12),
          { header: "Score total", kind: "number" },
          text("Verdict", 16),
          text("Score sheet shared", 12),
        ],
        rows: candidates.flatMap((c) =>
          c.mocks.map((m) => [
            c.name,
            c.email,
            `Mock ${m.number}`,
            m.startsAt ? formatDateTime(m.startsAt) : "Not set",
            m.interviewer,
            MOCK_STATUS_LABEL[m.status],
            m.reportStatus ?? "Not due",
            m.score?.total ?? null,
            m.score?.verdict ? VERDICT_LABEL[m.score.verdict] : null,
            m.score ? yesNo(m.score.published) : null,
          ]),
        ),
      },
    ],
  };
};

// ---------------------------------------------------------------------------
// Student profile (student=<id>)
// ---------------------------------------------------------------------------

/** Student profile (FR-4.3): each enrolment's balance, payments and refunds. */
const studentPayments: Builder = async (sp) => {
  const id = uuidParam(sp, "student");
  if (!id) return null;
  const s = await studentProfile(id);
  if (!s) return null;
  const course = (e: (typeof s.enrolments)[number]) => `${e.batch.course.code} · ${e.batch.code}`;
  return {
    file: `student-${fileSlug(s.fullName)}-payments`,
    entity: "Student",
    entityId: s.id,
    sheets: [
      {
        name: "Due payment",
        columns: [
          text("Course", 22),
          text("Currency", 10),
          money("Fee"),
          money("Discount"),
          money("Net fee"),
          money("Paid"),
          money("Balance"),
          text("Due by", 14),
          text("Status", 12),
        ],
        rows: s.enrolments.map((e) => [
          course(e),
          e.currency,
          str(e.fee),
          str(e.discountAmount),
          e.money.net,
          e.money.paid,
          e.money.balance,
          e.money.dueDate ? formatDay(e.money.dueDate) : null,
          e.money.status,
        ]),
      },
      {
        name: "Payments",
        columns: [
          text("Course", 22),
          text("Paid on", 14),
          money("Amount"),
          text("Currency", 10),
          { header: "Rate to LKR", kind: "rate" },
          money("LKR"),
          money("Counts as (course currency)"),
          text("Method", 24),
          text("Status", 16),
          text("Note", 30),
        ],
        rows: s.enrolments.flatMap((e) =>
          e.payments.map((p) => [
            course(e),
            formatDay(p.paidOn),
            str(p.amount),
            p.currency,
            p.rateToLkr.toFixed(6),
            str(p.amountLkr),
            p.status === "confirmed" ? str(p.appliedAmount) : null,
            [p.method, p.bankName, p.receiptNo && `No. ${p.receiptNo}`].filter(Boolean).join(" · "),
            PAYMENT_STATUS_LABEL[p.status],
            p.reviewNote,
          ]),
        ),
      },
      {
        name: "Refunds",
        columns: [
          text("Course", 22),
          text("Refunded on", 14),
          money("Amount"),
          text("Currency", 10),
          money("Deducted (course currency)"),
          text("Reason", 40),
          text("Recorded by"),
        ],
        rows: s.enrolments.flatMap((e) =>
          e.refunds.map((r) => [
            course(e),
            formatDay(r.refundedOn),
            str(r.amount),
            r.currency,
            str(r.appliedAmount),
            r.reason,
            r.recordedBy.name,
          ]),
        ),
      },
    ],
  };
};

/** /admin/insights (FR-2.7): year and course. Every figure behind the charts. */
const insights: Builder = async (sp) => {
  const [{ years, current }, courses] = await Promise.all([insightYears(), insightCourses()]);
  const year = years.find((y) => String(y) === sp.get("year")) ?? current;
  const course = courses.find((c) => c.id === sp.get("course"));
  const r = await insightsReport(year, course?.id);
  const count = (header: string): SheetColumn => ({ header, kind: "number" });
  const percent = (v: number | null) => (v === null ? "—" : `${v}%`);
  const past = r.months.filter((m) => m.month <= r.lastMonth);
  return {
    file: `acl-insights-${year}${course ? `-${course.code}` : ""}-${today()}`,
    entity: "Insights",
    sheets: [
      {
        name: "By month",
        columns: [
          text(`Month, ${year}`, 14),
          count("Registrations"),
          count("Enrolments"),
          ...r.courses.map((c) => count(`Enrolments ${c.code}`)),
          money("Income LKR"),
          money("Expenses LKR"),
        ],
        rows: past.map((m) => [
          MONTHS[m.month - 1]!,
          m.registrations,
          m.enrolments,
          ...r.courses.map((c) => m.byCourse.find((x) => x.courseId === c.id)?.count ?? 0),
          m.income,
          m.expenses,
        ]),
      },
      {
        name: "Collection today",
        columns: [
          text("Batch"),
          count("Students"),
          money("Fees LKR"),
          money("Collected LKR"),
          money("Outstanding LKR"),
          text("Collected", 12),
        ],
        rows: r.collection.rows.map((b) => [
          b.name,
          b.students,
          b.fee,
          b.collected,
          b.outstanding,
          percent(b.rate),
        ]),
      },
      {
        name: "Overdue today",
        columns: [
          text("Student"),
          text("Batch"),
          text("Due date", 14),
          count("Days late"),
          text("Age", 14),
          text("Currency", 10),
          money("Balance"),
          money("Balance LKR"),
        ],
        rows: r.overdue.rows.map((o) => [
          o.name,
          o.batch,
          formatDay(o.dueDate),
          o.daysLate,
          o.age,
          o.currency,
          o.balance,
          o.balanceLkr,
        ]),
      },
      {
        name: "Approvals",
        columns: [
          text(`Course, ${year}`, 32),
          count("Registrations"),
          count("Approved"),
          count("Rejected"),
          count("Waiting"),
          text("Approval rate", 14),
        ],
        rows: r.approvals.byCourse.map((c) => [
          c.name,
          c.total,
          c.approved,
          c.rejected,
          c.waiting,
          percent(c.rate),
        ]),
      },
      {
        name: "Sources",
        columns: [
          text(`Heard from, ${year}`, 28),
          count("New students"),
          text("Share", 10),
          money("Income LKR"),
        ],
        rows: r.sources.rows.map((s) => [s.source, s.students, percent(s.share), s.income]),
      },
      {
        name: "Margin",
        columns: [
          text(`Course, ${year}`, 32),
          money("Income LKR"),
          money("Expenses LKR"),
          money("Profit LKR"),
          text("Margin", 10),
        ],
        rows: r.margin.byCourse.map((c) => [
          c.name,
          c.income,
          c.expenses,
          c.profit,
          percent(c.rate),
        ]),
      },
    ],
  };
};

export const TABLE_EXPORTS = {
  insights,
  students,
  registrations,
  refunds,
  payments,
  expenses,
  admins,
  "exchange-rates": exchangeRates,
  audit,
  "batch-payments": batchPayments,
  assessments,
  "mock-reports": mockReports,
  "student-payments": studentPayments,
} satisfies Record<string, Builder>;

export type TableExportName = keyof typeof TABLE_EXPORTS;

export const tableExportName = z.enum(Object.keys(TABLE_EXPORTS) as [TableExportName]);
