import "server-only";
import { TABLE_PAGE_SIZE, type SortOf } from "@/lib/table";
import { z } from "zod";
import type { Prisma } from "@/generated/prisma/client";
import { formatMoney, toCents } from "@/lib/money";
import { ID_TYPES, WORK_STATUSES, whatsappSchema } from "@/lib/registration";
import type { RequestContext } from "@/server/auth/guards";
import { isUniqueViolation, prisma, TX_OPTIONS } from "@/server/db";
import { sendTemplate } from "@/server/email/send";
import { env } from "@/server/env";
import { enrolmentMoney } from "@/server/enrolment-money";
import { sumMoney } from "@/server/payments-math";
import { paidByEnrolment, paidOf } from "@/server/services/payments";
import { colomboToday } from "@/server/status";
import type { MyContactInput } from "@/server/validation/portal";

export { enrolmentMoney };

/** Students and enrolments for admins (FR-4.1 to FR-4.7, FR-10.2). */

export class StudentError extends Error {}

const live = { archivedAt: null };

/** FR-4.1 / FR-10.2: everyone in a batch or session, with fees, payments and a totals row. */
export async function batchStudents(batchId: string) {
  const enrolments = await prisma.enrolment.findMany({
    where: { batchId, ...live, status: "active" },
    include: {
      student: { include: { user: { select: { active: true } } } },
      instalments: { where: live, orderBy: { number: "asc" } },
    },
    orderBy: { student: { fullName: "asc" } },
  });
  const paid = await paidByEnrolment(enrolments.map((e) => e.id));
  const today = colomboToday();
  const rows = enrolments.map((e) => ({
    enrolmentId: e.id,
    studentId: e.studentId,
    name: e.student.fullName,
    email: e.student.email,
    whatsapp: e.student.whatsapp,
    city: e.student.city ?? "",
    country: e.student.country ?? "",
    location: [e.student.city, e.student.country].filter(Boolean).join(", "),
    workStatus: WORK_STATUSES.find((w) => w.value === e.student.workStatus)?.label ?? "",
    active: e.student.user.active,
    currency: e.currency,
    mockPackage: e.mockPackage,
    ...enrolmentMoney(e, paidOf(paid, e.id), today),
  }));
  return {
    rows,
    totals: {
      net: sumMoney(rows.map((r) => r.net)),
      paid: sumMoney(rows.map((r) => r.paid)),
      balance: sumMoney(rows.map((r) => r.balance)),
    },
  };
}

export type BatchStudentRow = Awaited<ReturnType<typeof batchStudents>>["rows"][number];

/** Student counts per batch (active enrolments), for batch boxes and tiles. */
export async function studentCountsByBatch(batchIds: string[]) {
  if (!batchIds.length) return new Map<string, number>();
  const groups = await prisma.enrolment.groupBy({
    by: ["batchId"],
    where: { batchId: { in: batchIds }, ...live, status: "active" },
    _count: true,
  });
  return new Map(groups.map((g) => [g.batchId, g._count]));
}

// ---------------------------------------------------------------------------
// Search (FR-4.4)
// ---------------------------------------------------------------------------

const STUDENT_ORDER: Record<SortOf<"students">, Prisma.StudentOrderByWithRelationInput> = {
  name: { fullName: "asc" },
  name_desc: { fullName: "desc" },
  newest: { createdAt: "desc" },
  oldest: { createdAt: "asc" },
};

/**
 * Phone search ignores spaces, dashes and the leading 0 or country code: the
 * last 9 digits typed (a Sri Lankan mobile without its 0) are matched against
 * the stored number's digits. Parameterised, so the input cannot change the SQL.
 */
async function studentsByPhoneDigits(digits: string) {
  const tail = digits.slice(-9);
  const rows = await prisma.$queryRaw<{ id: string }[]>`
    SELECT id FROM students
    WHERE archived_at IS NULL
      AND regexp_replace(whatsapp, '[^0-9]', '', 'g') LIKE ${"%" + tail + "%"}
    LIMIT 200`;
  return rows.map((r) => r.id);
}

export async function searchStudents(opts: {
  q?: string;
  courseId?: string;
  batchId?: string;
  sort?: SortOf<"students">;
  page?: number;
  /** Exports ask for more rows than a screen page. */
  pageSize?: number;
}) {
  const q = opts.q?.trim();
  const digits = q?.replace(/\D/g, "") ?? "";
  const phoneIds = digits.length >= 4 ? await studentsByPhoneDigits(digits) : [];
  const enrolmentFilter: Prisma.EnrolmentWhereInput = {
    ...live,
    ...(opts.batchId ? { batchId: opts.batchId } : {}),
    ...(opts.courseId ? { batch: { courseId: opts.courseId } } : {}),
  };
  const where: Prisma.StudentWhereInput = {
    ...live,
    ...(opts.batchId || opts.courseId ? { enrolments: { some: enrolmentFilter } } : {}),
    ...(q
      ? {
          OR: [
            { fullName: { contains: q, mode: "insensitive" } },
            { email: { contains: q.toLowerCase() } },
            ...(phoneIds.length ? [{ id: { in: phoneIds } }] : []),
            {
              enrolments: {
                some: { ...live, batch: { code: { contains: q, mode: "insensitive" } } },
              },
            },
          ],
        }
      : {}),
  };
  const page = Math.max(1, opts.page ?? 1);
  const [rows, total] = await Promise.all([
    prisma.student.findMany({
      where,
      orderBy: [STUDENT_ORDER[opts.sort ?? "name"], { id: "asc" }],
      skip: (page - 1) * (opts.pageSize ?? TABLE_PAGE_SIZE),
      take: opts.pageSize ?? TABLE_PAGE_SIZE,
      include: {
        user: { select: { active: true } },
        enrolments: {
          where: live,
          include: {
            batch: {
              select: { id: true, code: true, course: { select: { id: true, code: true } } },
            },
          },
        },
      },
    }),
    prisma.student.count({ where }),
  ]);
  return { rows, total, page };
}

// ---------------------------------------------------------------------------
// Profile (FR-4.3)
// ---------------------------------------------------------------------------

export async function studentProfile(id: string) {
  const student = await prisma.student.findFirst({
    where: { id, ...live },
    include: {
      user: { select: { id: true, active: true, passwordHash: true, lastLoginAt: true } },
      enrolments: {
        where: live,
        orderBy: { createdAt: "desc" },
        include: {
          batch: { include: { course: true } },
          instalments: { where: live, orderBy: { number: "asc" } },
          payments: { where: live, orderBy: [{ paidOn: "desc" }, { createdAt: "desc" }] },
          refunds: {
            where: live,
            orderBy: [{ refundedOn: "desc" }, { createdAt: "desc" }],
            include: { recordedBy: { select: { name: true } } },
          },
        },
      },
      registrations: { where: live, select: { id: true, batchId: true, createdAt: true } },
    },
  });
  if (!student) return null;
  const paymentIds = student.enrolments.flatMap((e) => e.payments.map((p) => p.id));
  const [paid, receipts] = await Promise.all([
    paidByEnrolment(student.enrolments.map((e) => e.id)),
    paymentIds.length
      ? prisma.file.findMany({
          where: {
            ownerType: "payment_receipt",
            ownerId: { in: paymentIds },
            status: "ready",
            ...live,
          },
          select: { id: true, ownerId: true, name: true, size: true },
          orderBy: { createdAt: "asc" },
        })
      : [],
  ]);
  return {
    ...student,
    enrolments: student.enrolments.map((e) => ({
      ...e,
      money: enrolmentMoney(e, paidOf(paid, e.id)),
      payments: e.payments.map((p) => ({
        ...p,
        receipts: receipts.filter((f) => f.ownerId === p.id),
      })),
    })),
  };
}

const optionalText = (max: number) =>
  z.preprocess(
    (v) => (typeof v === "string" && v.trim() === "" ? undefined : v),
    z.string().trim().max(max).optional(),
  );

/** Details ACL can edit (FR-4.2). Email changes the sign-in username too. */
export const studentDetailsSchema = z.object({
  fullName: z.string().trim().min(3, "Enter the full name").max(120),
  email: z.string().trim().toLowerCase().pipe(z.email("Enter a valid email")),
  whatsapp: whatsappSchema,
  country: optionalText(60),
  city: optionalText(60),
  workStatus: z.preprocess(
    (v) => (v === "" ? undefined : v),
    z.enum(["working", "studying", "both", "neither"]).optional(),
  ),
  jobTitle: optionalText(100),
  company: optionalText(100),
  idType: z.preprocess(
    (v) => (v === "" ? undefined : v),
    z.enum(ID_TYPES.map((t) => t.value) as [string, ...string[]]).optional(),
  ),
  idNumber: optionalText(40),
  timezone: optionalText(60),
  targetRole: optionalText(100),
  experienceYears: z.preprocess(
    (v) => (v === "" || v === undefined ? undefined : v),
    z.coerce.number().int().min(0).max(60).optional(),
  ),
});

export type StudentDetailsInput = z.output<typeof studentDetailsSchema>;

export async function updateStudentDetails(
  ctx: RequestContext,
  id: string,
  d: StudentDetailsInput,
) {
  const student = await prisma.student.findFirst({ where: { id, ...live } });
  if (!student) throw new StudentError("Student not found");
  if (d.email !== student.email) {
    const taken = await prisma.user.findUnique({ where: { email: d.email } });
    if (taken) throw new StudentError("Another account already uses that email");
  }
  try {
    await ctx.db.$transaction(async (tx) => {
      await tx.student.update({
        where: { id },
        data: {
          fullName: d.fullName,
          email: d.email,
          whatsapp: d.whatsapp,
          country: d.country ?? null,
          city: d.city ?? null,
          workStatus: d.workStatus ?? null,
          jobTitle: d.jobTitle ?? null,
          company: d.company ?? null,
          idType: d.idType ?? null,
          idNumber: d.idNumber ?? null,
          timezone: d.timezone ?? null,
          targetRole: d.targetRole ?? null,
          experienceYears: d.experienceYears ?? null,
        },
      });
      await tx.user.update({
        where: { id: student.userId },
        data: { email: d.email, name: d.fullName, phone: d.whatsapp },
      });
    }, TX_OPTIONS);
  } catch (e) {
    if (isUniqueViolation(e)) throw new StudentError("Another account already uses that email");
    throw e;
  }
}

/** Deactivate signs the student out everywhere; their records stay (FR-4.2, NFR-5.3). */
export async function setStudentActive(ctx: RequestContext, id: string, active: boolean) {
  const student = await prisma.student.findFirst({ where: { id, ...live } });
  if (!student) throw new StudentError("Student not found");
  await ctx.db.user.update({
    where: { id: student.userId },
    data: active ? { active: true } : { active: false, sessionVersion: { increment: 1 } },
  });
}

/** Move an enrolment to another batch of the same course; payments follow by id (FR-4.2, B2 #8). */
export async function moveEnrolment(ctx: RequestContext, enrolmentId: string, toBatchId: string) {
  const e = await prisma.enrolment.findFirst({
    where: { id: enrolmentId, ...live },
    include: { batch: true },
  });
  if (!e) throw new StudentError("Enrolment not found");
  const target = await prisma.batch.findFirst({ where: { id: toBatchId, ...live } });
  if (!target || target.courseId !== e.batch.courseId)
    throw new StudentError("Choose another batch of the same course");
  if (target.id === e.batchId) throw new StudentError("The student is already in that batch");
  const clash = await prisma.enrolment.findFirst({
    where: { studentId: e.studentId, batchId: target.id, ...live },
  });
  if (clash) throw new StudentError(`The student is already in ${target.code}`);
  await ctx.db.enrolment.update({ where: { id: enrolmentId }, data: { batchId: target.id } });
  return { from: e.batch.code, to: target.code };
}

/**
 * FR-4.1 "Balance payment reminder": email every active student in the batch
 * who still owes money. Returns how many were emailed.
 */
export async function sendBalanceReminders(batchId: string) {
  const batch = await prisma.batch.findFirst({
    where: { id: batchId, ...live },
    include: { course: true },
  });
  if (!batch) throw new StudentError("Batch not found");
  const { rows } = await batchStudents(batchId);
  const due = rows.filter((r) => r.active && toCents(r.balance) > 0n);
  for (const r of due) {
    await sendTemplate("balance_reminder", r.email, {
      name: r.name,
      course: batch.course.name,
      batch: batch.code,
      balance: formatMoney(r.balance, r.currency),
      action_url: `${env().APP_URL}/portal/payments`,
    });
  }
  return due.length;
}

export async function updateMyContact(ctx: RequestContext, input: MyContactInput) {
  const student = await prisma.student.findFirst({
    where: { userId: ctx.user.id, ...live },
    select: { id: true },
  });
  if (!student) throw new StudentError("Student record not found");
  await ctx.db.$transaction(async (tx) => {
    await tx.student.update({
      where: { id: student.id },
      data: {
        whatsapp: input.whatsapp,
        country: input.country ?? null,
        city: input.city ?? null,
        timezone: input.timezone ?? null,
      },
    });
    await tx.user.update({ where: { id: ctx.user.id }, data: { phone: input.whatsapp } });
  }, TX_OPTIONS);
}
