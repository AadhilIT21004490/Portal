import "server-only";
import { TABLE_PAGE_SIZE, type SortOf } from "@/lib/table";
import { Prisma } from "@/generated/prisma/client";
import { formatDay } from "@/lib/dates";
import { formatMoney, fromCents, toCents } from "@/lib/money";
import type { RequestContext } from "@/server/auth/guards";
import { prisma, TX_OPTIONS, writeAudit } from "@/server/db";
import { sendTemplate } from "@/server/email/send";
import { env } from "@/server/env";
import {
  appliedAmount,
  balanceOf,
  feeInstalment,
  multiplyByRate,
  netFee,
  netPaid,
} from "@/server/payments-math";
import { notify, notifyAdmins } from "@/server/services/notifications";
import { currentRates } from "@/server/services/exchange-rates";
import { colomboToday, feeStatus, reminderFor } from "@/server/status";
import type {
  PaymentFormInput,
  RefundFormInput,
  StudentPaymentInput,
} from "@/server/validation/payments";

/**
 * Payments, refunds and the money figures every view shares (FR-4.5, FR-7.x,
 * FR-2.2, NFR-5.2). "Paid" is always: confirmed payments minus refunds, in the
 * enrolment's currency. Pending uploads never count (FR-7.7).
 */

export class PaymentError extends Error {}

const live = { archivedAt: null };

// ---------------------------------------------------------------------------
// Money per enrolment
// ---------------------------------------------------------------------------

export interface EnrolmentPaid {
  confirmed: string;
  refunded: string;
  /** confirmed − refunded: what counts towards the fee. */
  paid: string;
  pendingCount: number;
}

/** Sums run in SQL (NFR-2.4, NFR-5.1). */
export async function paidByEnrolment(enrolmentIds: string[]): Promise<Map<string, EnrolmentPaid>> {
  const out = new Map<string, EnrolmentPaid>();
  if (!enrolmentIds.length) return out;
  const [confirmed, refunds, pending] = await Promise.all([
    prisma.payment.groupBy({
      by: ["enrolmentId"],
      where: { enrolmentId: { in: enrolmentIds }, status: "confirmed", ...live },
      _sum: { appliedAmount: true },
    }),
    prisma.refund.groupBy({
      by: ["enrolmentId"],
      where: { enrolmentId: { in: enrolmentIds }, ...live },
      _sum: { appliedAmount: true },
    }),
    prisma.payment.groupBy({
      by: ["enrolmentId"],
      where: { enrolmentId: { in: enrolmentIds }, status: "pending", ...live },
      _count: true,
    }),
  ]);
  for (const id of enrolmentIds) {
    const c = (confirmed.find((x) => x.enrolmentId === id)?._sum.appliedAmount ?? "0").toString();
    const r = (refunds.find((x) => x.enrolmentId === id)?._sum.appliedAmount ?? "0").toString();
    out.set(id, {
      confirmed: fromCents(toCents(c)),
      refunded: fromCents(toCents(r)),
      paid: netPaid(c, r),
      pendingCount: pending.find((x) => x.enrolmentId === id)?._count ?? 0,
    });
  }
  return out;
}

const NO_MONEY: EnrolmentPaid = {
  confirmed: "0.00",
  refunded: "0.00",
  paid: "0.00",
  pendingCount: 0,
};

export function paidOf(map: Map<string, EnrolmentPaid>, id: string): EnrolmentPaid {
  return map.get(id) ?? NO_MONEY;
}

// ---------------------------------------------------------------------------
// Rates and locked amounts (FR-7.3)
// ---------------------------------------------------------------------------

async function suggestedRate(currency: string): Promise<string | null> {
  if (currency === "LKR") return "1.000000";
  return (await currentRates()).find((r) => r.currency === currency)?.rate ?? null;
}

/**
 * The rate, LKR value and amount in the enrolment currency for some money.
 * A payment's own rate is the one entered (never written back to Settings).
 * A third currency (e.g. AED towards a SAR fee) goes through LKR at the
 * enrolment currency's current rate.
 */
async function lockAmounts(
  enrolmentCurrency: string,
  m: { amount: string; currency: string; rateToLkr?: string | null },
) {
  const rate =
    m.currency === "LKR" ? "1.000000" : (m.rateToLkr ?? (await suggestedRate(m.currency)));
  if (!rate) throw new PaymentError(`Enter the ${m.currency} to LKR rate`);
  const amountLkr = multiplyByRate(m.amount, rate);
  let enrolmentRate: string | null = null;
  if (enrolmentCurrency !== "LKR" && enrolmentCurrency !== m.currency) {
    enrolmentRate = await suggestedRate(enrolmentCurrency);
    if (!enrolmentRate)
      throw new PaymentError(`Add a ${enrolmentCurrency} rate in Settings → Exchange rates first`);
  }
  return {
    rateToLkr: rate,
    amountLkr,
    appliedAmount: appliedAmount({
      amount: m.amount,
      currency: m.currency,
      amountLkr,
      enrolmentCurrency,
      enrolmentRateToLkr: enrolmentRate,
    }),
  };
}

async function liveEnrolment(id: string) {
  const e = await prisma.enrolment.findFirst({
    where: { id, ...live },
    include: {
      batch: { include: { course: true } },
      student: { include: { user: { select: { id: true } } } },
      instalments: { where: live, orderBy: { number: "asc" } },
    },
  });
  if (!e) throw new PaymentError("Enrolment not found");
  return e;
}

// ---------------------------------------------------------------------------
// Payments
// ---------------------------------------------------------------------------

/** FR-7.2, FR-7.3: ACL records a payment; it is confirmed and its rate locked on save. */
export async function recordPayment(
  ctx: RequestContext,
  enrolmentId: string,
  input: PaymentFormInput,
) {
  const e = await liveEnrolment(enrolmentId);
  const amounts = await lockAmounts(e.currency, input);
  return ctx.db.payment.create({
    data: {
      enrolmentId,
      amount: input.amount,
      currency: input.currency,
      ...amounts,
      paidOn: input.paidOn,
      method: input.method ?? null,
      bankName: input.bankName ?? null,
      receiptNo: input.receiptNo ?? null,
      status: "confirmed",
      source: "admin",
      confirmedById: ctx.user.id,
      confirmedAt: new Date(),
    },
  });
}

/**
 * FR-15.4, FR-15.5: a student's Pay & upload. Only on their own active
 * enrolment, with at least one receipt they uploaded under the draft key. The
 * payment is pending (never counted as paid) until ACL confirms it; admins are
 * notified, and the receipts move onto the payment.
 */
export async function submitStudentPayment(
  ctx: RequestContext,
  enrolmentId: string,
  input: StudentPaymentInput,
) {
  const e = await prisma.enrolment.findFirst({
    where: { id: enrolmentId, ...live, student: { userId: ctx.user.id, archivedAt: null } },
    include: { batch: { include: { course: true } }, student: true },
  });
  // Someone else's enrolment looks exactly like a missing one (NFR-1.3).
  if (!e || e.status !== "active") throw new PaymentError("Enrolment not found");
  const receipts = await prisma.file.findMany({
    where: {
      ownerType: "student_receipt_draft",
      ownerId: input.draftKey,
      uploadedById: ctx.user.id,
      status: "ready",
      ...live,
    },
    select: { id: true },
  });
  if (!receipts.length) throw new PaymentError("Attach your receipt (PDF or photo)");
  const amounts = await lockAmounts(e.currency, { ...input, rateToLkr: null }).catch((err) => {
    if (err instanceof PaymentError)
      throw new PaymentError(
        `We cannot take ${input.currency} payments yet. Choose ${e.currency}, or contact ACL.`,
      );
    throw err;
  });
  const payment = await ctx.db.$transaction(async (tx) => {
    const p = await tx.payment.create({
      data: {
        enrolmentId,
        amount: input.amount,
        currency: input.currency,
        ...amounts,
        paidOn: input.paidOn,
        method: input.method,
        bankName: input.bankName ?? null,
        receiptNo: input.receiptNo ?? null,
        status: "pending",
        source: "student",
      },
    });
    await tx.file.updateMany({
      where: { id: { in: receipts.map((r) => r.id) } },
      data: { ownerType: "payment_receipt", ownerId: p.id },
    });
    return p;
  }, TX_OPTIONS);
  await notifyAdmins({
    type: "payment_upload",
    title: `${e.student.fullName} uploaded a payment: ${formatMoney(input.amount, input.currency)}`,
    body: `${e.batch.course.name} ${e.batch.code}`,
    link: `/admin/courses/${e.batch.courseId}/${e.batchId}/payments`,
  });
  return payment;
}

async function livePayment(id: string) {
  const p = await prisma.payment.findFirst({ where: { id, ...live } });
  if (!p) throw new PaymentError("Payment not found");
  return p;
}

/**
 * FR-7.7: confirm a student's upload. The rate is set now (from the form, or
 * the suggestion saved with the upload) and locked. The student is told.
 */
export async function confirmPayment(
  ctx: RequestContext,
  id: string,
  input: { rateToLkr?: string; note?: string },
) {
  const p = await livePayment(id);
  if (p.status !== "pending")
    throw new PaymentError("Only payments awaiting a check can be confirmed");
  const e = await liveEnrolment(p.enrolmentId);
  const amounts = await lockAmounts(e.currency, {
    amount: p.amount.toString(),
    currency: p.currency,
    rateToLkr: input.rateToLkr ?? p.rateToLkr.toFixed(6),
  });
  const now = new Date();
  const { count } = await ctx.db.payment.updateMany({
    where: { id, status: "pending", ...live },
    data: {
      ...amounts,
      status: "confirmed",
      confirmedById: ctx.user.id,
      confirmedAt: now,
      rateLockedAt: now,
      reviewNote: input.note ?? null,
    },
  });
  if (!count) throw new PaymentError("Someone else has already checked this payment");
  const amount = formatMoney(p.amount, p.currency);
  await Promise.allSettled([
    sendTemplate("payment_confirmed", e.student.email, {
      name: e.student.fullName,
      amount,
      instalment: `${e.batch.course.name} (${e.batch.code})`,
      action_url: `${env().APP_URL}/portal/payments`,
    }),
    notify([e.student.user.id], {
      type: "payment_confirmed",
      title: `Payment of ${amount} confirmed`,
      link: "/portal/payments",
    }),
  ]);
}

/** FR-7.7: reject a student's upload with a note the student sees. */
export async function rejectPayment(ctx: RequestContext, id: string, note: string) {
  const p = await livePayment(id);
  if (p.status !== "pending")
    throw new PaymentError("Only payments awaiting a check can be rejected");
  const e = await liveEnrolment(p.enrolmentId);
  const { count } = await ctx.db.payment.updateMany({
    where: { id, status: "pending", ...live },
    data: { status: "rejected", reviewNote: note },
  });
  if (!count) throw new PaymentError("Someone else has already checked this payment");
  const amount = formatMoney(p.amount, p.currency);
  await Promise.allSettled([
    sendTemplate("payment_rejected", e.student.email, {
      name: e.student.fullName,
      amount,
      reason: note,
      action_url: `${env().APP_URL}/portal/payments`,
    }),
    notify([e.student.user.id], {
      type: "payment_rejected",
      title: `Payment of ${amount} not accepted`,
      body: note,
      link: "/portal/payments",
    }),
  ]);
}

/** Date, method, bank and receipt: details that never change money. */
export async function updatePaymentDetails(
  ctx: RequestContext,
  id: string,
  input: {
    paidOn: Date;
    method?: string;
    bankName?: string;
    receiptNo?: string;
  },
) {
  await livePayment(id);
  await ctx.db.payment.update({
    where: { id },
    data: {
      paidOn: input.paidOn,
      method: input.method ?? null,
      bankName: input.bankName ?? null,
      receiptNo: input.receiptNo ?? null,
    },
  });
}

/**
 * NFR-5.2: the admin override for a locked rate. The database refuses the
 * change unless this transaction sets acl.rate_override; the reason is logged
 * next to the before/after audit row.
 */
export async function overridePaymentRate(
  ctx: RequestContext,
  id: string,
  input: { rateToLkr: string; reason: string },
) {
  const p = await livePayment(id);
  if (p.status !== "confirmed")
    throw new PaymentError("Only confirmed payments have a locked rate");
  if (p.currency === "LKR") throw new PaymentError("LKR payments always use a rate of 1");
  const e = await liveEnrolment(p.enrolmentId);
  const amounts = await lockAmounts(e.currency, {
    amount: p.amount.toString(),
    currency: p.currency,
    rateToLkr: input.rateToLkr,
  });
  await ctx.db.$transaction(async (tx) => {
    await tx.$queryRaw`SELECT set_config('acl.rate_override', 'on', true)`;
    await tx.payment.update({
      where: { id },
      data: { ...amounts, rateLockedAt: new Date() },
    });
  }, TX_OPTIONS);
  await writeAudit(
    { userId: ctx.user.id, ip: ctx.ip },
    {
      action: "rate_override",
      entity: "Payment",
      entityId: id,
      before: { rateToLkr: p.rateToLkr.toFixed(6), amountLkr: p.amountLkr.toFixed(2) },
      after: { rateToLkr: amounts.rateToLkr, amountLkr: amounts.amountLkr, reason: input.reason },
    },
  );
}

/** A payment entered by mistake: archived (never deleted), with the reason logged (NFR-5.3). */
export async function archivePayment(ctx: RequestContext, id: string, reason: string) {
  await livePayment(id);
  await ctx.db.payment.update({ where: { id }, data: { archivedAt: new Date() } });
  await writeAudit(
    { userId: ctx.user.id, ip: ctx.ip },
    { action: "archive_reason", entity: "Payment", entityId: id, after: { reason } },
  );
}

// ---------------------------------------------------------------------------
// Refunds (FR-4.5)
// ---------------------------------------------------------------------------

export async function recordRefund(
  ctx: RequestContext,
  enrolmentId: string,
  input: RefundFormInput,
) {
  const e = await liveEnrolment(enrolmentId);
  const amounts = await lockAmounts(e.currency, input);
  const paid = paidOf(await paidByEnrolment([enrolmentId]), enrolmentId).paid;
  if (toCents(amounts.appliedAmount) > toCents(paid))
    throw new PaymentError(
      `The refund is more than this enrolment's paid total (${formatMoney(paid, e.currency)})`,
    );
  return ctx.db.$transaction(async (tx) => {
    const refund = await tx.refund.create({
      data: {
        enrolmentId,
        amount: input.amount,
        currency: input.currency,
        ...amounts,
        refundedOn: input.refundedOn,
        method: input.method ?? null,
        reason: input.reason,
        recordedById: ctx.user.id,
      },
    });
    if (input.withdraw)
      await tx.enrolment.update({ where: { id: enrolmentId }, data: { status: "withdrawn" } });
    return refund;
  }, TX_OPTIONS);
}

// ---------------------------------------------------------------------------
// Fee and due date (FR-7.1, FR-7.4, O-5)
// ---------------------------------------------------------------------------

/** Change fee or discount. The course fee row follows the new net fee; its due date stays. */
export async function updateFee(
  ctx: RequestContext,
  enrolmentId: string,
  input: { fee: string; discountAmount: string; discountNote?: string },
) {
  const e = await liveEnrolment(enrolmentId);
  const fee = feeInstalment(netFee(input.fee, input.discountAmount));
  await ctx.db.$transaction(async (tx) => {
    await tx.enrolment.update({
      where: { id: enrolmentId },
      data: {
        fee: input.fee,
        discountAmount: input.discountAmount,
        discountNote: input.discountNote ?? null,
      },
    });
    const [row] = e.instalments;
    if (row) await tx.instalment.update({ where: { id: row.id }, data: { amount: fee.amount } });
    else
      await tx.instalment.create({
        data: { enrolmentId, ...fee, dueDate: e.batch.feeDueDate ?? null },
      });
  }, TX_OPTIONS);
}

/** O-5: set one student's fee due date (null clears). A new date gets fresh reminders. */
export async function updateDueDate(ctx: RequestContext, enrolmentId: string, date: Date | null) {
  const e = await liveEnrolment(enrolmentId);
  const [row] = e.instalments;
  if (!row) throw new PaymentError("This enrolment has no course fee to date");
  if ((row.dueDate?.getTime() ?? null) === (date?.getTime() ?? null)) return;
  await ctx.db.instalment.update({
    where: { id: row.id },
    data: { dueDate: date, dueSoonSentAt: null, overdueSentAt: null },
  });
}

// ---------------------------------------------------------------------------
// Totals per batch and course (FR-3.1, FR-7.6, FR-2.2)
// ---------------------------------------------------------------------------

export interface BatchMoneyRow {
  courseId: string;
  batchId: string;
  students: number;
  net: string;
  paid: string;
  outstanding: string;
}

/**
 * Per batch, in the course currency, over active enrolments: net fee, paid
 * (confirmed − refunds) and outstanding (each student's balance, never below
 * 0). The batch list adds the same numbers row by row, so they always match.
 */
export async function batchMoney(filter: { courseId?: string; batchId?: string } = {}) {
  const rows = await prisma.$queryRaw<
    {
      course_id: string;
      batch_id: string;
      students: number;
      net: string;
      paid: string;
      outstanding: string;
    }[]
  >`
    WITH e AS (
      SELECT en.id, en.batch_id, b.course_id,
             GREATEST(en.fee - en.discount_amount, 0) AS net,
             COALESCE(p.total, 0) - COALESCE(r.total, 0) AS paid
      FROM enrolments en
      JOIN batches b ON b.id = en.batch_id AND b.archived_at IS NULL
      JOIN courses c ON c.id = b.course_id AND c.archived_at IS NULL
      LEFT JOIN (SELECT enrolment_id, SUM(applied_amount) AS total FROM payments
                 WHERE status = 'confirmed' AND archived_at IS NULL GROUP BY enrolment_id) p
             ON p.enrolment_id = en.id
      LEFT JOIN (SELECT enrolment_id, SUM(applied_amount) AS total FROM refunds
                 WHERE archived_at IS NULL GROUP BY enrolment_id) r
             ON r.enrolment_id = en.id
      WHERE en.archived_at IS NULL AND en.status = 'active'
        AND (${filter.courseId ?? null}::uuid IS NULL OR b.course_id = ${filter.courseId ?? null}::uuid)
        AND (${filter.batchId ?? null}::uuid IS NULL OR en.batch_id = ${filter.batchId ?? null}::uuid)
    )
    SELECT course_id, batch_id, COUNT(*)::int AS students,
           SUM(net)::text AS net, SUM(paid)::text AS paid,
           SUM(GREATEST(net - paid, 0))::text AS outstanding
    FROM e GROUP BY course_id, batch_id`;
  return rows.map<BatchMoneyRow>((r) => ({
    courseId: r.course_id,
    batchId: r.batch_id,
    students: r.students,
    net: fromCents(toCents(r.net)),
    paid: fromCents(toCents(r.paid)),
    outstanding: fromCents(toCents(r.outstanding)),
  }));
}

export function sumBatchMoney(rows: BatchMoneyRow[]) {
  const add = (k: "net" | "paid" | "outstanding") =>
    fromCents(rows.reduce<bigint>((t, r) => t + toCents(r[k]), 0n));
  return {
    students: rows.reduce((n, r) => n + r.students, 0),
    net: add("net"),
    paid: add("paid"),
    outstanding: add("outstanding"),
  };
}

/**
 * FR-2.2 dashboard box, in LKR across all courses. Paid uses each payment's
 * locked LKR value (minus refunds); fees and outstanding of non-LKR courses
 * use today's rate from Settings, so they are labelled as estimates.
 */
export async function paymentsOverviewLkr() {
  const [byBatch, courses, rates, lkr] = await Promise.all([
    batchMoney(),
    prisma.course.findMany({ where: live, select: { id: true, currency: true } }),
    currentRates(),
    prisma.$queryRaw<{ paid: string | null; refunded: string | null }[]>`
      SELECT
        (SELECT SUM(p.amount_lkr) FROM payments p
           JOIN enrolments en ON en.id = p.enrolment_id AND en.archived_at IS NULL AND en.status = 'active'
           JOIN batches b ON b.id = en.batch_id AND b.archived_at IS NULL
           JOIN courses c ON c.id = b.course_id AND c.archived_at IS NULL
          WHERE p.status = 'confirmed' AND p.archived_at IS NULL)::text AS paid,
        (SELECT SUM(r.amount_lkr) FROM refunds r
           JOIN enrolments en ON en.id = r.enrolment_id AND en.archived_at IS NULL AND en.status = 'active'
           JOIN batches b ON b.id = en.batch_id AND b.archived_at IS NULL
           JOIN courses c ON c.id = b.course_id AND c.archived_at IS NULL
          WHERE r.archived_at IS NULL)::text AS refunded`,
  ]);
  let fee = 0n;
  let outstanding = 0n;
  const missingRates = new Set<string>();
  for (const r of byBatch) {
    const cur = courses.find((c) => c.id === r.courseId)?.currency ?? "LKR";
    const rate = cur === "LKR" ? "1" : rates.find((x) => x.currency === cur)?.rate;
    if (!rate) {
      missingRates.add(cur);
      continue;
    }
    fee += toCents(multiplyByRate(r.net, rate));
    outstanding += toCents(multiplyByRate(r.outstanding, rate));
  }
  const paid = toCents(lkr[0]?.paid ?? "0") - toCents(lkr[0]?.refunded ?? "0");
  return {
    fee: fromCents(fee),
    paid: fromCents(paid),
    outstanding: fromCents(outstanding),
    estimated: courses.some((c) => c.currency !== "LKR"),
    missingRates: [...missingRates],
  };
}

/** Every Overdue balance (FR-7.5), longest overdue first, in the enrolment's currency. */
export async function overdueBalances(today = colomboToday(), courseId?: string) {
  const enrolments = await prisma.enrolment.findMany({
    where: {
      ...live,
      status: "active",
      batch: { ...live, course: live, ...(courseId ? { courseId } : {}) },
      instalments: { some: { ...live, dueDate: { lt: today } } },
    },
    include: {
      student: { select: { id: true, fullName: true } },
      batch: { select: { code: true, courseId: true, course: { select: { code: true } } } },
      instalments: { where: live, orderBy: { number: "asc" } },
    },
  });
  const paid = await paidByEnrolment(enrolments.map((e) => e.id));
  return enrolments
    .flatMap((e) => {
      const [i] = e.instalments;
      if (!i?.dueDate) return [];
      const amount = i.amount.toString();
      const done = paidOf(paid, e.id).paid;
      if (feeStatus({ amount, paid: done, dueDate: i.dueDate }, today) !== "Overdue") return [];
      return [
        {
          enrolmentId: e.id,
          studentId: e.student.id,
          name: e.student.fullName,
          courseId: e.batch.courseId,
          batch: `${e.batch.course.code} ${e.batch.code}`,
          currency: e.currency,
          balance: fromCents(toCents(amount) - toCents(done)),
          dueDate: i.dueDate,
        },
      ];
    })
    .sort((a, b) => a.dueDate.getTime() - b.dueDate.getTime());
}

/** Students whose balance is Overdue, per course (FR-2.1 tile, FR-7.5). */
export async function overdueStudentsByCourse(today = colomboToday()) {
  const counts = new Map<string, number>();
  for (const o of await overdueBalances(today))
    counts.set(o.courseId, (counts.get(o.courseId) ?? 0) + 1);
  return counts;
}

// ---------------------------------------------------------------------------
// All payments (FR-7.6)
// ---------------------------------------------------------------------------

const PAYMENT_ORDER: Record<SortOf<"money">, Prisma.PaymentOrderByWithRelationInput> = {
  newest: { paidOn: "desc" },
  oldest: { paidOn: "asc" },
  high: { amountLkr: "desc" },
  low: { amountLkr: "asc" },
};

const REFUND_ORDER: Record<SortOf<"money">, Prisma.RefundOrderByWithRelationInput> = {
  newest: { refundedOn: "desc" },
  oldest: { refundedOn: "asc" },
  high: { amountLkr: "desc" },
  low: { amountLkr: "asc" },
};

/** Search by student name or email; it narrows totals too, like any other filter. */
const studentMatches = (q: string | undefined): Prisma.EnrolmentWhereInput =>
  q
    ? {
        student: {
          OR: [
            { fullName: { contains: q, mode: "insensitive" } },
            { email: { contains: q.toLowerCase() } },
          ],
        },
      }
    : {};

export interface PaymentFilters {
  year?: number;
  month?: number;
  courseId?: string;
  batchId?: string;
  status?: "confirmed" | "pending" | "rejected";
  /** Student name or email. */
  q?: string;
  sort?: SortOf<"money">;
  page?: number;
  /** Exports ask for more rows than a screen page. */
  pageSize?: number;
}

function dateRange(year?: number, month?: number) {
  if (!year) return undefined;
  const from = new Date(Date.UTC(year, month ? month - 1 : 0, 1));
  const to = month ? new Date(Date.UTC(year, month, 1)) : new Date(Date.UTC(year + 1, 0, 1));
  return { gte: from, lt: to };
}

export async function listPayments(f: PaymentFilters) {
  const range = dateRange(f.year, f.month);
  const enrolment: Prisma.EnrolmentWhereInput = {
    ...live,
    batch: {
      ...live,
      ...(f.batchId ? { id: f.batchId } : {}),
      ...(f.courseId ? { courseId: f.courseId } : {}),
    },
    ...studentMatches(f.q),
  };
  const where: Prisma.PaymentWhereInput = {
    ...live,
    enrolment,
    ...(range ? { paidOn: range } : {}),
    ...(f.status ? { status: f.status } : {}),
  };
  const page = Math.max(1, f.page ?? 1);
  const [rows, total, received, refunds, pendingCount] = await Promise.all([
    prisma.payment.findMany({
      where,
      orderBy: [PAYMENT_ORDER[f.sort ?? "newest"], { createdAt: "desc" }, { id: "asc" }],
      skip: (page - 1) * (f.pageSize ?? TABLE_PAGE_SIZE),
      take: f.pageSize ?? TABLE_PAGE_SIZE,
      include: {
        enrolment: {
          include: {
            student: { select: { id: true, fullName: true } },
            batch: {
              select: {
                id: true,
                code: true,
                course: { select: { id: true, code: true, name: true } },
              },
            },
            instalments: { where: live, orderBy: { number: "asc" } },
          },
        },
      },
    }),
    prisma.payment.count({ where }),
    prisma.payment.aggregate({
      where: { ...where, status: "confirmed" },
      _sum: { amountLkr: true },
      _count: true,
    }),
    prisma.refund.aggregate({
      where: { ...live, enrolment, ...(range ? { refundedOn: range } : {}) },
      _sum: { amountLkr: true },
    }),
    prisma.payment.count({ where: { ...where, status: "pending" } }),
  ]);
  const receivedLkr = fromCents(toCents((received._sum.amountLkr ?? "0").toString()));
  const refundedLkr = fromCents(toCents((refunds._sum.amountLkr ?? "0").toString()));
  const receipts = rows.length
    ? await prisma.file.groupBy({
        by: ["ownerId"],
        where: {
          ownerType: "payment_receipt",
          ownerId: { in: rows.map((r) => r.id) },
          status: "ready",
          ...live,
        },
        _count: true,
      })
    : [];
  return {
    rows: rows.map((r) => ({
      ...r,
      receiptCount: receipts.find((x) => x.ownerId === r.id)?._count ?? 0,
    })),
    total,
    page,
    totals: {
      receivedLkr,
      confirmedCount: received._count,
      refundedLkr,
      netLkr: netPaid(receivedLkr, refundedLkr),
      pendingCount,
    },
  };
}

export async function pendingPaymentCount() {
  return prisma.payment.count({
    where: { ...live, status: "pending", enrolment: { ...live, batch: { ...live } } },
  });
}

/**
 * FR-7.6: LKR received per month and course for a year: confirmed payments by
 * payment date minus refunds by refund date (locked LKR values).
 */
export async function monthCourseMatrix(year: number) {
  const from = new Date(Date.UTC(year, 0, 1));
  const to = new Date(Date.UTC(year + 1, 0, 1));
  const rows = await prisma.$queryRaw<{ month: number; course_id: string; total: string }[]>`
    SELECT month, course_id, SUM(amount)::text AS total FROM (
      SELECT EXTRACT(MONTH FROM p.paid_on)::int AS month, b.course_id, p.amount_lkr AS amount
        FROM payments p
        JOIN enrolments en ON en.id = p.enrolment_id AND en.archived_at IS NULL
        JOIN batches b ON b.id = en.batch_id AND b.archived_at IS NULL
       WHERE p.status = 'confirmed' AND p.archived_at IS NULL
         AND p.paid_on >= ${from} AND p.paid_on < ${to}
      UNION ALL
      SELECT EXTRACT(MONTH FROM r.refunded_on)::int, b.course_id, -r.amount_lkr
        FROM refunds r
        JOIN enrolments en ON en.id = r.enrolment_id AND en.archived_at IS NULL
        JOIN batches b ON b.id = en.batch_id AND b.archived_at IS NULL
       WHERE r.archived_at IS NULL AND r.refunded_on >= ${from} AND r.refunded_on < ${to}
    ) x GROUP BY month, course_id`;
  return rows.map((r) => ({
    month: r.month,
    courseId: r.course_id,
    lkr: fromCents(toCents(r.total)),
  }));
}

/** Years that have payments, newest first, always including this year. */
export async function paymentYears() {
  const rows = await prisma.$queryRaw<{ y: number }[]>`
    SELECT DISTINCT EXTRACT(YEAR FROM paid_on)::int AS y FROM payments WHERE archived_at IS NULL`;
  const thisYear = colomboToday().getUTCFullYear();
  return [...new Set([thisYear, ...rows.map((r) => r.y)])].sort((a, b) => b - a);
}

// ---------------------------------------------------------------------------
// Refunds list (FR-4.5)
// ---------------------------------------------------------------------------

export async function listRefunds(f: {
  year?: number;
  /** Student name or email. */
  q?: string;
  sort?: SortOf<"money">;
  page?: number;
  pageSize?: number;
}) {
  const range = dateRange(f.year);
  const where: Prisma.RefundWhereInput = {
    ...live,
    ...(range ? { refundedOn: range } : {}),
    ...(f.q ? { enrolment: studentMatches(f.q) } : {}),
  };
  const page = Math.max(1, f.page ?? 1);
  const [rows, total, sum] = await Promise.all([
    prisma.refund.findMany({
      where,
      orderBy: [REFUND_ORDER[f.sort ?? "newest"], { createdAt: "desc" }, { id: "asc" }],
      skip: (page - 1) * (f.pageSize ?? TABLE_PAGE_SIZE),
      take: f.pageSize ?? TABLE_PAGE_SIZE,
      include: {
        recordedBy: { select: { name: true } },
        enrolment: {
          include: {
            student: true,
            batch: {
              select: { id: true, code: true, course: { select: { id: true, name: true } } },
            },
          },
        },
      },
    }),
    prisma.refund.count({ where }),
    prisma.refund.aggregate({ where, _sum: { amountLkr: true } }),
  ]);
  return {
    rows,
    total,
    page,
    totalLkr: fromCents(toCents((sum._sum.amountLkr ?? "0").toString())),
  };
}

// ---------------------------------------------------------------------------
// Nightly reminders (FR-17.2)
// ---------------------------------------------------------------------------

/**
 * Email each unpaid course fee due within 3 days or newly overdue, once. Run nightly
 * by /api/cron/reminders. Inactive students and withdrawn enrolments are skipped.
 */
export async function runPaymentReminders(today = colomboToday()) {
  const horizon = new Date(today.getTime() + 3 * 24 * 3600_000);
  const enrolments = await prisma.enrolment.findMany({
    where: {
      ...live,
      status: "active",
      student: { ...live, user: { active: true, archivedAt: null } },
      batch: { ...live, course: live },
      instalments: { some: { ...live, dueDate: { lte: horizon } } },
    },
    include: {
      student: { include: { user: { select: { id: true } } } },
      batch: { include: { course: true } },
      instalments: { where: live, orderBy: { number: "asc" } },
    },
  });
  const paid = await paidByEnrolment(enrolments.map((e) => e.id));
  let dueSoon = 0;
  let overdue = 0;
  for (const e of enrolments) {
    const [i] = e.instalments;
    if (!i) continue;
    const amount = i.amount.toString();
    const paidSoFar = paidOf(paid, e.id).paid;
    const kind = reminderFor({ ...i, amount, paid: paidSoFar }, today);
    if (!kind || !i.dueDate) continue;
    const course = `${e.batch.course.name} (${e.batch.code})`;
    const vars = {
      name: e.student.fullName,
      instalment: course,
      amount: formatMoney(balanceOf(amount, paidSoFar).balance, e.currency),
      due_date: formatDay(i.dueDate),
      action_url: `${env().APP_URL}/portal/payments`,
    };
    // Mark first so a crash after sending never repeats the email tomorrow.
    const { count } = await prisma.instalment.updateMany({
      where: {
        id: i.id,
        ...(kind === "overdue" ? { overdueSentAt: null } : { dueSoonSentAt: null }),
      },
      data: kind === "overdue" ? { overdueSentAt: new Date() } : { dueSoonSentAt: new Date() },
    });
    if (!count) continue;
    try {
      await sendTemplate(
        kind === "overdue" ? "instalment_overdue" : "instalment_due",
        e.student.email,
        vars,
      );
      await notify([e.student.user.id], {
        type: kind === "overdue" ? "instalment_overdue" : "instalment_due",
        title:
          kind === "overdue"
            ? `Your balance of ${vars.amount} is overdue`
            : `Your balance of ${vars.amount} is due on ${vars.due_date}`,
        body: course,
        link: "/portal/payments",
      });
      if (kind === "overdue") overdue++;
      else dueSoon++;
    } catch (err) {
      console.error("Reminder failed", i.id, err);
    }
  }
  return { dueSoon, overdue };
}
