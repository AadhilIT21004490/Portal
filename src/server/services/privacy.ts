import "server-only";
import type { RequestContext } from "@/server/auth/guards";
import { prisma, TX_OPTIONS, writeAudit } from "@/server/db";
import { deleteObject, storageConfigured } from "@/server/storage/s3";
import { notifyAdmins } from "@/server/services/notifications";
import { hitRateLimit } from "@/server/rate-limit";

/**
 * Personal data on request (NFR-1.7, Sri Lanka PDPA No. 9 of 2022):
 * export everything held about a student, and erase it.
 *
 * Erasing anonymises in place rather than deleting rows. Money records
 * (enrolment fees, instalments, payments, refunds and payment receipts) stay,
 * because ACL must keep them for tax; they no longer carry a name.
 */

export class PrivacyError extends Error {}

const ERASED = "Erased student";
/** Files that hold the student's own documents or work; payment receipts are kept. */
const REGISTRATION_FILES = ["registration_receipt", "registration_cv", "registration_case_study"];
const MOCK_FILES = ["mock_report", "mock_file"];
const ENROLMENT_FILES = ["candidate_material"];
const SUBMISSION_FILES = ["submission_file", "marked_script"];
const DRAFT_FILES = ["student_receipt_draft", "submission_draft"];
/** Not in the student's own copy: ACL's interview questions and brief. */
const ADMIN_ONLY_FILES = ["mock_file"];

async function studentIds(studentId: string) {
  const student = await prisma.student.findUnique({
    where: { id: studentId },
    include: {
      registrations: { select: { id: true } },
      enrolments: {
        select: {
          id: true,
          mocks: { select: { id: true } },
          submissions: { select: { id: true } },
        },
      },
    },
  });
  if (!student) return null;
  const enrolmentIds = student.enrolments.map((e) => e.id);
  return {
    student,
    registrationIds: student.registrations.map((r) => r.id),
    enrolmentIds,
    mockIds: student.enrolments.flatMap((e) => e.mocks.map((m) => m.id)),
    submissionIds: student.enrolments.flatMap((e) => e.submissions.map((s) => s.id)),
  };
}

function ownedFilesWhere(ids: NonNullable<Awaited<ReturnType<typeof studentIds>>>) {
  return {
    OR: [
      { ownerType: { in: REGISTRATION_FILES }, ownerId: { in: ids.registrationIds } },
      { ownerType: { in: MOCK_FILES }, ownerId: { in: ids.mockIds } },
      { ownerType: { in: ENROLMENT_FILES }, ownerId: { in: ids.enrolmentIds } },
      { ownerType: { in: SUBMISSION_FILES }, ownerId: { in: ids.submissionIds } },
      { ownerType: { in: DRAFT_FILES }, uploadedById: ids.student.userId },
    ],
  };
}

// ---------------------------------------------------------------------------
// Export
// ---------------------------------------------------------------------------

/**
 * Everything ACL holds about one student, as plain JSON (NFR-1.7). `forStudent`
 * leaves out ACL's interview questions, which are not the student's data.
 */
export async function personalDataExport(studentId: string, opts: { forStudent: boolean }) {
  const ids = await studentIds(studentId);
  if (!ids) return null;
  const { student } = ids;
  const [user, registrations, enrolments, notifications, files] = await Promise.all([
    prisma.user.findUnique({
      where: { id: student.userId },
      select: {
        email: true,
        name: true,
        phone: true,
        role: true,
        active: true,
        createdAt: true,
        lastLoginAt: true,
      },
    }),
    prisma.registration.findMany({
      where: { studentId },
      include: { course: { select: { name: true } }, batch: { select: { code: true } } },
      orderBy: { createdAt: "asc" },
    }),
    prisma.enrolment.findMany({
      where: { studentId },
      orderBy: { createdAt: "asc" },
      include: {
        batch: { select: { code: true, course: { select: { name: true, code: true } } } },
        instalments: { orderBy: { number: "asc" } },
        payments: { orderBy: { paidOn: "asc" } },
        refunds: { orderBy: { refundedOn: "asc" } },
        mocks: { orderBy: { number: "asc" }, include: { score: true } },
        submissions: {
          orderBy: [{ assessmentId: "asc" }, { version: "asc" }],
          include: { assessment: { select: { moduleNo: true, title: true } } },
        },
      },
    }),
    prisma.notification.findMany({
      where: { userId: student.userId },
      orderBy: { createdAt: "asc" },
      select: { type: true, title: true, body: true, createdAt: true, readAt: true },
    }),
    prisma.file.findMany({
      where: {
        OR: [
          ...ownedFilesWhere(ids).OR,
          {
            ownerType: "payment_receipt",
            ownerId: {
              in: (
                await prisma.payment.findMany({
                  where: { enrolmentId: { in: ids.enrolmentIds } },
                  select: { id: true },
                })
              ).map((p) => p.id),
            },
          },
        ],
        ...(opts.forStudent ? { ownerType: { notIn: ADMIN_ONLY_FILES } } : {}),
      },
      select: {
        ownerType: true,
        name: true,
        mime: true,
        size: true,
        createdAt: true,
        archivedAt: true,
      },
      orderBy: { createdAt: "asc" },
    }),
  ]);
  const { userId: _u, ...profile } = student;
  void _u;
  return {
    about:
      "Personal data held by ACL Academy (Sri Lanka Personal Data Protection Act No. 9 of 2022). " +
      "Files are listed by name; ask ACL for a copy of any of them.",
    exportedAt: new Date().toISOString(),
    profile: { ...profile, registrations: undefined, enrolments: undefined },
    account: user,
    registrations: registrations.map((r) => ({
      course: r.course.name,
      batch: r.batch.code,
      status: r.status,
      submittedAt: r.createdAt,
      answers: r.answers,
      rejectReason: r.rejectReason,
    })),
    enrolments: enrolments.map((e) => ({
      course: e.batch.course.name,
      batch: e.batch.code,
      status: e.status,
      fee: e.fee,
      currency: e.currency,
      discount: e.discountAmount,
      plan: e.plan,
      mockPackage: e.mockPackage,
      enrolledAt: e.createdAt,
      instalments: e.instalments.map((i) => ({
        number: i.number,
        label: i.label,
        amount: i.amount,
        dueDate: i.dueDate,
      })),
      payments: e.payments.map((p) => ({
        paidOn: p.paidOn,
        amount: p.amount,
        currency: p.currency,
        amountLkr: p.amountLkr,
        method: p.method,
        bankName: p.bankName,
        receiptNo: p.receiptNo,
        status: p.status,
      })),
      refunds: e.refunds.map((r) => ({
        refundedOn: r.refundedOn,
        amount: r.amount,
        currency: r.currency,
        reason: r.reason,
      })),
      mocks: e.mocks.map((m) => ({
        number: m.number,
        kind: m.kind,
        startsAt: m.startsAt,
        status: m.status,
        reportSentAt: m.reportSentAt,
        notes: m.notes,
        score: m.score,
      })),
      submissions: e.submissions.map((s) => ({
        module: s.assessment.moduleNo,
        title: s.assessment.title,
        version: s.version,
        submittedAt: s.submittedAt,
        note: s.note,
        mark: s.mark,
        feedback: s.feedback,
      })),
    })),
    notifications,
    files,
  };
}

// ---------------------------------------------------------------------------
// Student asks; ACL erases
// ---------------------------------------------------------------------------

/** A student asks ACL to erase their data: admins get a notification (NFR-1.7). */
export async function requestErasure(ctx: RequestContext, studentId: string) {
  if (!(await hitRateLimit(`erasure:${ctx.user.id}`, 3, 24 * 60 * 60)))
    throw new PrivacyError("You have already sent this request. ACL will contact you.");
  const student = await prisma.student.findFirst({
    where: { id: studentId, userId: ctx.user.id },
    select: { id: true, fullName: true },
  });
  if (!student) throw new PrivacyError("Not found");
  await writeAudit(
    { userId: ctx.user.id, ip: ctx.ip },
    { action: "erasure_requested", entity: "Student", entityId: student.id },
  );
  await notifyAdmins({
    type: "erasure_request",
    title: "Data deletion request",
    body: `${student.fullName} asked ACL to delete their personal data.`,
    link: `/admin/students/${student.id}`,
  });
}

/**
 * Erase a student's personal data (NFR-1.7). Anonymises their profile, account,
 * registrations, mock notes, feedback and notifications, scrubs matching audit
 * snapshots, withdraws active enrolments, closes the login and removes their
 * documents from storage. Fees, payments, refunds and payment receipts stay.
 */
export async function eraseStudentData(ctx: RequestContext, studentId: string, confirm: string) {
  if (confirm.trim().toUpperCase() !== "ERASE") throw new PrivacyError("Type ERASE to confirm");
  const ids = await studentIds(studentId);
  if (!ids) throw new PrivacyError("Student not found");
  const { student } = ids;
  if (student.erasedAt) throw new PrivacyError("This student's data was already erased");
  if (student.userId === ctx.user.id) throw new PrivacyError("You cannot erase yourself");

  const now = new Date();
  const tag = student.id.slice(0, 8);
  const erasedEmail = (id: string) => `erased-${id}@erased.invalid`;
  const needles = [student.email, student.idNumber, student.whatsapp, student.fullName]
    .map((s) => s?.trim().toLowerCase())
    .filter((s): s is string => !!s && s.length >= 5);
  const entityIds = [student.id, student.userId, ...ids.registrationIds];
  const files = await prisma.file.findMany({
    where: { ...ownedFilesWhere(ids), storageKey: { not: null } },
    select: { id: true, storageKey: true },
  });

  // Base client on purpose: the audited client would copy the old values into
  // the audit log. This function writes its own entry below.
  const counts = await prisma.$transaction(async (tx) => {
    await tx.student.update({
      where: { id: student.id },
      data: {
        fullName: `${ERASED} ${tag}`,
        email: erasedEmail(student.id),
        whatsapp: "",
        country: null,
        city: null,
        workStatus: null,
        jobTitle: null,
        company: null,
        highestQualification: null,
        heardFrom: null,
        idType: null,
        idNumber: null,
        timezone: null,
        targetRole: null,
        experienceYears: null,
        erasedAt: now,
        archivedAt: student.archivedAt ?? now,
      },
    });
    await tx.user.update({
      where: { id: student.userId },
      data: {
        email: erasedEmail(student.userId),
        name: `${ERASED} ${tag}`,
        phone: null,
        passwordHash: null,
        totpSecret: null,
        totpEnabledAt: null,
        active: false,
        archivedAt: now,
        sessionVersion: { increment: 1 },
      },
    });
    for (const r of ids.registrationIds)
      await tx.registration.update({
        where: { id: r },
        data: {
          fullName: `${ERASED} ${tag}`,
          email: erasedEmail(r),
          answers: { erased: true },
          ip: null,
          rejectReason: null,
        },
      });
    const withdrawn = await tx.enrolment.updateMany({
      where: { studentId: student.id, status: "active" },
      data: { status: "withdrawn" },
    });
    await tx.enrolment.updateMany({
      where: { studentId: student.id, discountNote: { not: null } },
      data: { discountNote: null },
    });
    await tx.mock.updateMany({ where: { id: { in: ids.mockIds } }, data: { notes: null } });
    await tx.mockScore.updateMany({
      where: { mockId: { in: ids.mockIds } },
      data: { strengths: null, improve: null },
    });
    await tx.submission.updateMany({
      where: { id: { in: ids.submissionIds } },
      data: { note: null, feedback: null },
    });
    await tx.notification.updateMany({
      where: { userId: student.userId },
      data: { title: "Erased", body: null, link: null, archivedAt: now, readAt: now },
    });
    await tx.authToken.updateMany({
      where: { userId: student.userId, usedAt: null },
      data: { usedAt: now, archivedAt: now },
    });
    const archivedFiles = await tx.file.updateMany({
      where: ownedFilesWhere(ids),
      data: { name: "erased", archivedAt: now },
    });
    await tx.rateLimit.deleteMany({ where: { key: { contains: student.email } } });

    // Audit snapshots that name the student: only this transaction may rewrite them.
    await tx.$executeRaw`SELECT set_config('acl.pdpa_erasure', 'on', true)`;
    const scrubbed = await tx.$executeRaw`
      UPDATE audit_log
         SET before = CASE WHEN before IS NULL THEN NULL ELSE '{"erased": true}'::jsonb END,
             after  = CASE WHEN after  IS NULL THEN NULL ELSE '{"erased": true}'::jsonb END,
             ip     = CASE WHEN actor_id = ${student.userId}::uuid THEN NULL ELSE ip END
       WHERE entity_id = ANY(${entityIds}::text[])
          OR actor_id = ${student.userId}::uuid
          OR EXISTS (
               SELECT 1 FROM unnest(${needles}::text[]) AS n
                WHERE strpos(lower(coalesce(before::text, '')), n) > 0
                   OR strpos(lower(coalesce(after::text, '')), n) > 0
             )`;
    await tx.$executeRaw`SELECT set_config('acl.pdpa_erasure', 'off', true)`;
    return { withdrawn: withdrawn.count, files: archivedFiles.count, auditRows: scrubbed };
  }, TX_OPTIONS);

  // Stored documents go after the commit; a failure is recorded, not hidden.
  let removed = 0;
  const failed: string[] = [];
  if (files.length && storageConfigured())
    for (const f of files)
      try {
        await deleteObject(f.storageKey!);
        removed++;
      } catch {
        failed.push(f.id);
      }

  await writeAudit(
    { userId: ctx.user.id, ip: ctx.ip },
    {
      action: "student_erased",
      entity: "Student",
      entityId: student.id,
      after: { ...counts, storageRemoved: removed, storageFailed: failed },
    },
  );
  return { ...counts, storageRemoved: removed, storageFailed: failed.length };
}
