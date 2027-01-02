import "server-only";
import type { Prisma } from "@/generated/prisma/client";
import { TABLE_PAGE_SIZE, type SortOf } from "@/lib/table";
import { z } from "zod";
import type { Batch, Course } from "@/generated/prisma/client";
import { PAYMENT_CURRENCIES } from "@/lib/currency";
import { parseDateInput } from "@/lib/dates";
import { parseMoneyInput, toCents } from "@/lib/money";
import {
  CASE_STUDY_FILES,
  CV_FILES,
  RECEIPT_FILES,
  registrationSchemas,
  slugify,
  type RegistrationAnswers,
} from "@/lib/registration";
import type { RequestContext } from "@/server/auth/guards";
import { isUniqueViolation, prisma, writeAudit } from "@/server/db";
import { sendTemplate } from "@/server/email/send";
import { env } from "@/server/env";
import { hitRateLimit } from "@/server/rate-limit";
import { enrolStudent, EnrolError } from "@/server/services/enrolments";
import { notifyAdmins } from "@/server/services/notifications";

/** Online registrations (FR-12.1 to FR-12.3, FR-16.1 to FR-16.9). */

export class RegistrationError extends Error {}

const live = { archivedAt: null };

// ---------------------------------------------------------------------------
// Public side
// ---------------------------------------------------------------------------

/** The batch behind /register/[course]/[batch] (class courses), if it takes registrations. */
export async function findOpenBatch(courseSlug: string, batchSlug: string) {
  const courses = await prisma.course.findMany({
    where: { ...live, type: "standard" },
    include: { batches: { where: { ...live, status: { not: "completed" } } } },
  });
  const course = courses.find((c) => slugify(c.code) === courseSlug);
  const batch = course?.batches.find((b) => slugify(b.code) === batchSlug);
  return course && batch ? { ...batch, course } : null;
}

/** The session behind /register/mock-interview/[session]. */
export async function findOpenSession(sessionSlug: string) {
  const courses = await prisma.course.findMany({
    where: { ...live, type: "mock_interview" },
    include: { batches: { where: { ...live, status: { not: "completed" } } } },
  });
  for (const course of courses) {
    const batch = course.batches.find((b) => slugify(b.code) === sessionSlug);
    if (batch) return { ...batch, course };
  }
  return null;
}

/** Path of a batch's public registration form. */
export function registrationPath(course: { code: string; type: string }, batchCode: string) {
  return course.type === "mock_interview"
    ? `/register/mock-interview/${slugify(batchCode)}`
    : `/register/${slugify(course.code)}/${slugify(batchCode)}`;
}

/** Every batch and session open for registration, for the /register index. */
export async function openRegistrationLinks() {
  const batches = await prisma.batch.findMany({
    where: { ...live, status: { not: "completed" }, course: live },
    include: { course: true },
    orderBy: [{ course: { createdAt: "asc" } }, { startDate: "asc" }, { code: "asc" }],
  });
  return batches.map((b) => ({
    course: b.course.name,
    code: b.code,
    startDate: b.startDate,
    href: registrationPath(b.course, b.code),
  }));
}

type OpenBatch = Batch & { course: Course };

/**
 * Validate and store a registration. Rate limit, duplicate block and file
 * checks happen here; the CAPTCHA is checked by the caller first.
 */
export async function submitRegistration(input: {
  batch: OpenBatch;
  draftKey: string;
  raw: Record<string, unknown>;
  ip: string | null;
}) {
  const { batch, draftKey, raw, ip } = input;
  const kind = batch.course.type === "mock_interview" ? "mock" : "class";

  if (!(await hitRateLimit(`reg:submit:${ip ?? "unknown"}`, 10, 60 * 60)))
    throw new RegistrationError("Too many registrations from this network. Try again in an hour.");

  // Every step again on the server; the browser checks can be bypassed.
  const answers: Record<string, unknown> = {};
  const fieldErrors: Record<string, string> = {};
  for (const schema of registrationSchemas(kind)) {
    const r = schema.safeParse(raw);
    if (r.success) Object.assign(answers, r.data);
    else for (const i of r.error.issues) fieldErrors[String(i.path[0])] ??= i.message;
  }
  const a = answers as RegistrationAnswers;
  if (Object.keys(fieldErrors).length === 0) {
    if (kind === "mock" && !a.mockPackage) fieldErrors.mockPackage = "Choose how many mocks";
  }
  if (Object.keys(fieldErrors).length) return { ok: false as const, fieldErrors };

  // FR-16.9: one live registration per batch and email, and not already enrolled.
  const email = a.email;
  const dup = await prisma.registration.findFirst({
    where: { batchId: batch.id, email, ...live, status: { not: "rejected" } },
  });
  const enrolled = await prisma.enrolment.findFirst({
    where: { batchId: batch.id, ...live, student: { email } },
  });
  if (dup || enrolled)
    return {
      ok: false as const,
      fieldErrors: { email: `This email has already registered for ${batch.code}` },
    };

  // Files: only ready uploads under this form's draft key count.
  const files = await prisma.file.findMany({
    where: { ownerId: draftKey, status: "ready", ...live },
    select: { id: true, ownerType: true },
  });
  const count = (t: string) => files.filter((f) => f.ownerType === t).length;
  const receipts = count("registration_receipt");
  if (receipts < RECEIPT_FILES.min || receipts > RECEIPT_FILES.max)
    fieldErrors.receipts = "Upload 1 to 3 receipt files";
  if (kind === "mock") {
    if (count("registration_cv") !== CV_FILES.max) fieldErrors.cv = "Upload your CV";
    if (count("registration_case_study") > CASE_STUDY_FILES.max)
      fieldErrors.caseStudies = "Upload at most 3 case study files";
  }
  if (Object.keys(fieldErrors).length) return { ok: false as const, fieldErrors };

  let registration;
  try {
    registration = await prisma.registration.create({
      data: {
        courseId: batch.course.id,
        batchId: batch.id,
        email,
        fullName: a.fullName,
        answers: answers as object,
        draftKey,
        ip,
      },
    });
  } catch (e) {
    if (isUniqueViolation(e))
      return {
        ok: false as const,
        fieldErrors: { email: `This email has already registered for ${batch.code}` },
      };
    throw e;
  }
  await prisma.file.updateMany({
    where: { id: { in: files.map((f) => f.id) } },
    data: { ownerId: registration.id },
  });
  await writeAudit(
    { userId: null, ip },
    {
      action: "create",
      entity: "Registration",
      entityId: registration.id,
      after: { batch: batch.code, email, fullName: a.fullName },
    },
  );

  // FR-16.8: confirmation to the applicant, email to ACL, inbox item. Email
  // failures must not lose the registration, which is already saved.
  const vars = { name: a.fullName, course: batch.course.name, batch: batch.code };
  const link = `${env().APP_URL}/admin/registrations/${registration.id}`;
  await Promise.allSettled([
    sendTemplate("registration_received", email, vars),
    sendTemplate("registration_admin", env().ADMIN_NOTIFY_EMAIL, {
      ...vars,
      email,
      whatsapp: a.whatsapp,
      action_url: link,
    }),
    notifyAdmins({
      type: "registration",
      title: `New registration: ${a.fullName}`,
      body: `${batch.course.name} ${batch.code}`,
      link: `/admin/registrations/${registration.id}`,
    }),
  ]).then((results) =>
    results
      .filter((r) => r.status === "rejected")
      .forEach((r) =>
        console.error("Registration follow-up failed", (r as PromiseRejectedResult).reason),
      ),
  );
  return { ok: true as const, id: registration.id };
}

// ---------------------------------------------------------------------------
// Admin side
// ---------------------------------------------------------------------------

const REG_ORDER: Record<SortOf<"registrations">, Prisma.RegistrationOrderByWithRelationInput> = {
  oldest: { createdAt: "asc" },
  newest: { createdAt: "desc" },
  name: { fullName: "asc" },
};

export async function listRegistrations(
  status: "new" | "approved" | "rejected",
  opts: { page?: number; pageSize?: number; q?: string; sort?: SortOf<"registrations"> } = {},
) {
  const { page = 1, pageSize = TABLE_PAGE_SIZE, q } = opts;
  const sort = opts.sort ?? (status === "new" ? "oldest" : "newest");
  const where: Prisma.RegistrationWhereInput = {
    ...live,
    status,
    ...(q
      ? {
          OR: [
            { fullName: { contains: q, mode: "insensitive" } },
            { email: { contains: q.toLowerCase() } },
            { course: { name: { contains: q, mode: "insensitive" } } },
            { batch: { code: { contains: q, mode: "insensitive" } } },
          ],
        }
      : {}),
  };
  const [rows, total] = await Promise.all([
    prisma.registration.findMany({
      where,
      orderBy: [REG_ORDER[sort], { id: "asc" }],
      skip: (page - 1) * pageSize,
      take: pageSize,
      include: { course: { select: { name: true } }, batch: { select: { code: true } } },
    }),
    prisma.registration.count({ where }),
  ]);
  return { rows, total };
}

export async function registrationCounts() {
  const groups = await prisma.registration.groupBy({
    by: ["status"],
    where: live,
    _count: true,
  });
  const get = (s: string) => groups.find((g) => g.status === s)?._count ?? 0;
  return { new: get("new"), approved: get("approved"), rejected: get("rejected") };
}

export async function getRegistration(id: string) {
  const reg = await prisma.registration.findFirst({
    where: { id, ...live },
    include: {
      course: true,
      batch: true,
      decidedBy: { select: { name: true } },
      student: { select: { id: true } },
    },
  });
  if (!reg) return null;
  const files = await prisma.file.findMany({
    where: {
      ownerId: reg.id,
      status: "ready",
      ...live,
      ownerType: { startsWith: "registration_" },
    },
    orderBy: { createdAt: "asc" },
    select: { id: true, ownerType: true, name: true, size: true },
  });
  return { ...reg, answers: reg.answers as unknown as RegistrationAnswers, files };
}

const money = (label: string) =>
  z.string().transform((v, ctx) => {
    const p = parseMoneyInput(v);
    if (p === null) {
      ctx.addIssue({ code: "custom", message: `Enter the ${label} as an amount` });
      return z.NEVER;
    }
    return p;
  });

/** What ACL confirms when approving: the enrolment terms and the first payment (FR-12.2). */
export const approveSchema = z
  .object({
    fee: money("course fee"),
    discountAmount: z.preprocess((v) => (v === "" ? "0" : v), money("discount")),
    discountNote: z.preprocess(
      (v) => (typeof v === "string" && v.trim() === "" ? undefined : v),
      z.string().trim().max(200).optional(),
    ),
    mockPackage: z.preprocess(
      (v) => (v === "" || v === undefined ? undefined : v),
      z.coerce.number().int().min(1).max(3).optional(),
    ),
    amount: money("amount paid"),
    currency: z.enum(PAYMENT_CURRENCIES),
    paidOn: z.string().transform((v, ctx) => {
      const d = parseDateInput(v);
      if (!d) {
        ctx.addIssue({ code: "custom", message: "Enter the payment date" });
        return z.NEVER;
      }
      return d;
    }),
    rateToLkr: z.preprocess(
      (v) => (typeof v === "string" && v.trim() === "" ? undefined : v),
      z
        .string()
        .trim()
        .regex(/^\d{1,8}(\.\d{1,6})?$/, "Enter the rate, e.g. 80.25")
        .optional(),
    ),
    method: z.string().trim().max(60).optional(),
    bankName: z.string().trim().max(80).optional(),
    receiptNo: z.string().trim().max(60).optional(),
  })
  .superRefine((v, ctx) => {
    if (toCents(v.discountAmount) > toCents(v.fee))
      ctx.addIssue({ code: "custom", path: ["discountAmount"], message: "More than the fee" });
    if (toCents(v.amount) <= 0n)
      ctx.addIssue({ code: "custom", path: ["amount"], message: "Enter the amount paid" });
    if (v.currency !== "LKR" && v.rateToLkr && Number(v.rateToLkr) <= 0)
      ctx.addIssue({ code: "custom", path: ["rateToLkr"], message: "The rate must be positive" });
  });

export async function approveRegistration(
  ctx: RequestContext,
  id: string,
  input: z.output<typeof approveSchema>,
) {
  const reg = await getRegistration(id);
  if (!reg) throw new RegistrationError("Registration not found");
  if (reg.status !== "new") throw new RegistrationError("This registration was already decided");
  if (reg.batch.archivedAt) throw new RegistrationError("Its batch has been archived");
  const a = reg.answers;
  const isMock = reg.course.type === "mock_interview";
  if (isMock && !input.mockPackage) throw new RegistrationError("Choose the mock package");

  try {
    return await enrolStudent(ctx, {
      batch: { ...reg.batch, course: reg.course },
      registrationId: reg.id,
      details: {
        fullName: a.fullName,
        email: reg.email,
        whatsapp: a.whatsapp,
        country: a.country,
        city: a.city,
        workStatus: a.workStatus,
        jobTitle: a.jobTitle ?? null,
        company: a.company ?? null,
        highestQualification: a.highestQualification,
        heardFrom: a.heardFrom,
        idType: a.idType,
        idNumber: a.idNumber,
        timezone: a.timezone ?? null,
        targetRole: a.targetRole ?? null,
        experienceYears: a.experienceYears ?? null,
      },
      terms: {
        fee: input.fee,
        discountAmount: input.discountAmount,
        discountNote: input.discountNote ?? null,
        mockPackage: isMock ? (input.mockPackage ?? null) : null,
      },
      firstPayment: {
        amount: input.amount,
        currency: input.currency,
        paidOn: input.paidOn,
        method: input.method || null,
        bankName: input.bankName || null,
        receiptNo: input.receiptNo || null,
        rateToLkr: input.currency === "LKR" ? null : (input.rateToLkr ?? null),
      },
      alsoInTx: async (tx, { studentId }) => {
        const updated = await tx.registration.updateMany({
          where: { id: reg.id, status: "new" },
          data: { status: "approved", decidedById: ctx.user.id, decidedAt: new Date(), studentId },
        });
        // Two admins approving at once: only the first wins.
        if (updated.count !== 1)
          throw new RegistrationError("This registration was already decided");
      },
    });
  } catch (e) {
    if (e instanceof EnrolError) throw new RegistrationError(e.message);
    throw e;
  }
}

export async function rejectRegistration(ctx: RequestContext, id: string, reason: string) {
  const reg = await getRegistration(id);
  if (!reg) throw new RegistrationError("Registration not found");
  if (reg.status !== "new") throw new RegistrationError("This registration was already decided");
  await ctx.db.registration.update({
    where: { id },
    data: {
      status: "rejected",
      rejectReason: reason,
      decidedById: ctx.user.id,
      decidedAt: new Date(),
    },
  });
  await sendTemplate("registration_rejected", reg.email, {
    name: reg.fullName,
    course: reg.course.name,
    batch: reg.batch.code,
    reason,
  });
}
