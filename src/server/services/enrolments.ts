import "server-only";
import type { RequestContext } from "@/server/auth/guards";
import { issueAuthToken } from "@/server/auth/tokens";
import { type Db, isUniqueViolation, prisma, TX_OPTIONS } from "@/server/db";
import { sendTemplate } from "@/server/email/send";
import { env } from "@/server/env";
import {
  appliedAmount,
  defaultDueDates,
  multiplyByRate,
  netFee,
  splitInstalments,
} from "@/server/payments-math";
import { currentRates } from "@/server/services/exchange-rates";
import { notify } from "@/server/services/notifications";

/**
 * Enrolling a student (FR-1.2, FR-4.2, FR-4.7, FR-7.1, FR-12.2). Shared by
 * registration approval and "Add student". Everything runs in one transaction
 * through the audited client, so a failure leaves no half-made student.
 */

export class EnrolError extends Error {}

export type Tx = Parameters<Parameters<Db["$transaction"]>[0]>[0];

export interface PersonalDetails {
  fullName: string;
  email: string;
  whatsapp: string;
  country?: string | null;
  city?: string | null;
  workStatus?: string | null;
  jobTitle?: string | null;
  company?: string | null;
  highestQualification?: string | null;
  heardFrom?: string | null;
  idType?: string | null;
  idNumber?: string | null;
  timezone?: string | null;
  targetRole?: string | null;
  experienceYears?: number | null;
}

export interface EnrolmentTerms {
  fee: string;
  discountAmount: string;
  discountNote: string | null;
  plan: number;
  mockPackage: number | null;
}

export interface FirstPayment {
  amount: string;
  currency: string;
  paidOn: Date;
  method: string | null;
  bankName: string | null;
  receiptNo: string | null;
  /** Rate to LKR on the payment date; ignored for LKR. */
  rateToLkr: string | null;
}

type BatchWithCourse = {
  id: string;
  code: string;
  /** O-5 defaults; absent means none set. */
  firstDueDate?: Date | null;
  secondDueDate?: Date | null;
  finalDueDate?: Date | null;
  course: { id: string; name: string; currency: string; plansAllowed: number[]; type: string };
};

function studentData(d: PersonalDetails) {
  return {
    fullName: d.fullName,
    email: d.email.toLowerCase(),
    whatsapp: d.whatsapp,
    country: d.country ?? null,
    city: d.city ?? null,
    workStatus: d.workStatus ?? null,
    jobTitle: d.jobTitle ?? null,
    company: d.company ?? null,
    highestQualification: d.highestQualification ?? null,
    heardFrom: d.heardFrom ?? null,
    idType: d.idType ?? null,
    idNumber: d.idNumber ?? null,
    timezone: d.timezone ?? null,
    targetRole: d.targetRole ?? null,
    experienceYears: d.experienceYears ?? null,
  };
}

/** The student for this email: an existing one (another course, FR-4.7) or a new account. */
async function findOrCreateStudent(tx: Tx, details: PersonalDetails) {
  const email = details.email.toLowerCase();
  const user = await tx.user.findUnique({ where: { email }, include: { student: true } });
  if (user?.role === "admin")
    throw new EnrolError("This email belongs to an admin account. Use a different email.");
  if (user?.archivedAt) throw new EnrolError("This email belongs to an archived account.");
  if (user) {
    const student =
      user.student ??
      (await tx.student.create({ data: { userId: user.id, ...studentData(details) } }));
    return { student, user, isNewAccount: !user.passwordHash };
  }
  const created = await tx.user.create({
    data: { email, name: details.fullName, role: "student", phone: details.whatsapp },
  });
  const student = await tx.student.create({
    data: { userId: created.id, ...studentData(details) },
  });
  return { student, user: created, isNewAccount: true };
}

async function createEnrolment(
  tx: Tx,
  studentId: string,
  batch: BatchWithCourse,
  terms: EnrolmentTerms,
  registrationId: string | null,
) {
  if (!batch.course.plansAllowed.includes(terms.plan))
    throw new EnrolError("That payment plan is not allowed for this course");
  const already = await tx.enrolment.findFirst({
    where: { studentId, batchId: batch.id, archivedAt: null },
  });
  if (already) throw new EnrolError(`This student is already in ${batch.code}`);
  const net = netFee(terms.fee, terms.discountAmount);
  const enrolment = await tx.enrolment.create({
    data: {
      studentId,
      batchId: batch.id,
      fee: terms.fee,
      currency: batch.course.currency,
      plan: terms.plan,
      discountAmount: terms.discountAmount,
      discountNote: terms.discountNote,
      mockPackage: terms.mockPackage,
      registrationId,
    },
  });
  const dues = defaultDueDates(terms.plan, {
    first: batch.firstDueDate ?? null,
    second: batch.secondDueDate ?? null,
    final: batch.finalDueDate ?? null,
  });
  for (const [idx, i] of splitInstalments(net, terms.plan).entries()) {
    await tx.instalment.create({
      data: { enrolmentId: enrolment.id, ...i, dueDate: dues[idx] ?? null },
    });
  }
  return enrolment;
}

/** Look up today's suggested rate when the form did not give one. */
async function rateFor(currency: string): Promise<string | null> {
  if (currency === "LKR") return "1.000000";
  return (await currentRates()).find((r) => r.currency === currency)?.rate ?? null;
}

async function recordConfirmedPayment(
  tx: Tx,
  adminId: string,
  enrolment: { id: string; currency: string },
  p: FirstPayment,
) {
  const rate = p.currency === "LKR" ? "1.000000" : (p.rateToLkr ?? (await rateFor(p.currency)));
  if (!rate)
    throw new EnrolError(
      `Enter the ${p.currency} to LKR rate, or add one in Settings → Exchange rates`,
    );
  const amountLkr = multiplyByRate(p.amount, rate);
  let enrolmentRate: string | null = null;
  if (enrolment.currency !== "LKR" && enrolment.currency !== p.currency) {
    enrolmentRate = await rateFor(enrolment.currency);
    if (!enrolmentRate)
      throw new EnrolError(`Add a ${enrolment.currency} rate in Settings → Exchange rates first`);
  }
  return tx.payment.create({
    data: {
      enrolmentId: enrolment.id,
      instalmentNo: 1,
      amount: p.amount,
      currency: p.currency,
      rateToLkr: rate,
      amountLkr,
      appliedAmount: appliedAmount({
        amount: p.amount,
        currency: p.currency,
        amountLkr,
        enrolmentCurrency: enrolment.currency,
        enrolmentRateToLkr: enrolmentRate,
      }),
      paidOn: p.paidOn,
      method: p.method,
      bankName: p.bankName,
      receiptNo: p.receiptNo,
      status: "confirmed",
      source: "registration",
      confirmedById: adminId,
      confirmedAt: new Date(),
    },
  });
}

/**
 * Enrol a student in a batch: account (or the existing one), enrolment,
 * instalments and, from a registration, the confirmed first payment. Then
 * email their access (FR-1.2, O-6: a set-password link, never a password).
 */
export async function enrolStudent(
  ctx: RequestContext,
  input: {
    batch: BatchWithCourse;
    details: PersonalDetails;
    terms: EnrolmentTerms;
    firstPayment?: FirstPayment;
    registrationId?: string;
    /** Extra writes in the same transaction (e.g. mark the registration approved). */
    alsoInTx?: (tx: Tx, ids: { studentId: string; enrolmentId: string }) => Promise<void>;
  },
) {
  let result: Awaited<ReturnType<typeof findOrCreateStudent>> & { enrolmentId: string };
  try {
    result = await ctx.db.$transaction(async (tx) => {
      const found = await findOrCreateStudent(tx, input.details);
      const enrolment = await createEnrolment(
        tx,
        found.student.id,
        input.batch,
        input.terms,
        input.registrationId ?? null,
      );
      if (input.firstPayment)
        await recordConfirmedPayment(tx, ctx.user.id, enrolment, input.firstPayment);
      await input.alsoInTx?.(tx, { studentId: found.student.id, enrolmentId: enrolment.id });
      return { ...found, enrolmentId: enrolment.id };
    }, TX_OPTIONS);
  } catch (e) {
    if (isUniqueViolation(e)) throw new EnrolError("This student is already enrolled here");
    throw e;
  }

  await sendAccessEmail(result.user, result.isNewAccount, input.batch);
  await notify([result.user.id], {
    type: "enrolled",
    title: `You are enrolled in ${input.batch.course.name} (${input.batch.code})`,
    link: "/portal",
  });
  return {
    studentId: result.student.id,
    enrolmentId: result.enrolmentId,
    isNewAccount: result.isNewAccount,
  };
}

/** New accounts get a set-password link; existing ones a "you were added" note. */
export async function sendAccessEmail(
  user: { id: string; email: string; name: string; active: boolean },
  isNewAccount: boolean,
  batch: BatchWithCourse,
) {
  const vars = {
    name: user.name,
    course: batch.course.name,
    batch: batch.code,
    email: user.email,
  };
  if (isNewAccount) {
    const token = await issueAuthToken(user.id, "set_password");
    await sendTemplate("account_access", user.email, {
      ...vars,
      action_url: `${env().APP_URL}/set-password?token=${token}`,
    });
  } else {
    await sendTemplate("enrolment_added", user.email, {
      ...vars,
      action_url: `${env().APP_URL}/login`,
    });
  }
}

/** Resend a student's set-password link (they lost the email or it expired). */
export async function resendStudentAccess(studentId: string) {
  const student = await prisma.student.findFirst({
    where: { id: studentId, archivedAt: null },
    include: {
      user: true,
      enrolments: {
        where: { archivedAt: null },
        orderBy: { createdAt: "desc" },
        take: 1,
        include: { batch: { include: { course: true } } },
      },
    },
  });
  if (!student) throw new EnrolError("Student not found");
  if (!student.user.active) throw new EnrolError("Reactivate the student first");
  const enrolment = student.enrolments[0];
  if (!enrolment) throw new EnrolError("The student has no enrolment");
  await sendAccessEmail(student.user, !student.user.passwordHash, enrolment.batch);
}
