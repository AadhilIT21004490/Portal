import "server-only";
import { prisma } from "@/server/db";
import { classSlots, groupByMonth } from "@/server/class-schedule";
import { listClasses } from "@/server/services/classes";
import { NOTICE_ATTACHMENT } from "@/server/services/notices";
import { studentProfile } from "@/server/services/students";
import { classStatus } from "@/server/status";

/**
 * The student portal's data (FR-15.1 to FR-15.6, FR-4.7). Money comes from
 * the same functions as the admin views (studentProfile → paidByEnrolment,
 * enrolmentMoney), so the figures always match (FR-15.3). Callers pass the
 * signed-in student's own id, or an admin previewing one (FR-18.1).
 */

const live = { archivedAt: null };

/** The student record of a signed-in student user, or null. */
export async function studentIdForUser(userId: string) {
  const s = await prisma.student.findFirst({ where: { userId, ...live }, select: { id: true } });
  return s?.id ?? null;
}

/** Notices a student sees: everyone's, and those to the courses and batches they are active in. */
export async function noticesForStudent(
  active: { courseId: string; batchId: string }[],
  take = 50,
) {
  if (!active.length) return [];
  const rows = await prisma.notice.findMany({
    where: {
      ...live,
      OR: [
        { audience: "all" },
        { audience: "course", courseId: { in: active.map((a) => a.courseId) } },
        { audience: "batch", batchId: { in: active.map((a) => a.batchId) } },
      ],
    },
    orderBy: { createdAt: "desc" },
    take,
    include: { course: { select: { name: true } }, batch: { select: { code: true } } },
  });
  const files = rows.length
    ? await prisma.file.findMany({
        where: {
          ownerType: NOTICE_ATTACHMENT,
          ownerId: { in: rows.map((r) => r.id) },
          status: "ready",
          ...live,
        },
        orderBy: { createdAt: "asc" },
        select: { id: true, ownerId: true, name: true, size: true },
      })
    : [];
  return rows.map((r) => ({
    id: r.id,
    title: r.title,
    body: r.body,
    createdAt: r.createdAt,
    audienceLabel:
      r.audience === "all"
        ? "Everyone"
        : r.audience === "course"
          ? (r.course?.name ?? "Your course")
          : `${r.course?.name ?? ""} ${r.batch?.code ?? ""}`.trim(),
    files: files
      .filter((f) => f.ownerId === r.id)
      .map((f) => ({ id: f.id, name: f.name, size: f.size })),
  }));
}

async function classesOf(batchId: string, totalClasses: number | null, now: Date) {
  const rows = await listClasses(batchId);
  const classes = rows.map((c) => ({
    id: c.id,
    number: c.number,
    topic: c.topic,
    startsAt: c.startsAt,
    endsAt: c.endsAt,
    meetingLink: c.meetingLink,
    lecturer: c.lecturer,
    notes: c.notes,
    links: c.links,
    rescheduled: !!c.rescheduledAt,
    state: classStatus(c.startsAt, now),
    files: [...c.files, ...c.syllabusFiles].map((f) => ({ id: f.id, name: f.name, size: f.size })),
  }));
  // Students see classes, not empty admin slots.
  const groups = groupByMonth(classSlots(classes, null)).map((g) => ({
    month: g.month,
    classes: g.slots.flatMap((s) => (s.cls ? [s.cls] : [])),
  }));
  const total = Math.max(totalClasses ?? 0, classes.length);
  const completed = classes.filter((c) => c.state === "done").length;
  const next =
    classes
      .filter((c) => c.startsAt && c.state !== "done")
      .sort((a, b) => a.startsAt!.getTime() - b.startsAt!.getTime())[0] ?? null;
  return { groups, total, completed, next, count: classes.length };
}

/** Everything the portal shows for one student. Null if the student does not exist. */
export async function portalData(studentId: string, now = new Date()) {
  const profile = await studentProfile(studentId);
  if (!profile) return null;
  const enrolments = await Promise.all(
    profile.enrolments.map(async (e) => {
      const course = e.batch.course;
      const isClassCourse = course.grouping === "batch";
      const classes =
        isClassCourse && e.status === "active"
          ? await classesOf(e.batchId, e.batch.totalClasses, now)
          : null;
      return {
        id: e.id,
        status: e.status,
        currency: e.currency,
        plan: e.plan,
        mockPackage: e.mockPackage,
        course: {
          id: course.id,
          name: course.name,
          code: course.code,
          colour: course.colour,
          grouping: course.grouping,
          type: course.type,
        },
        batch: {
          id: e.batch.id,
          code: e.batch.code,
          startDate: e.batch.startDate,
          endDate: e.batch.endDate,
          whatsappGroupUrl: e.batch.whatsappGroupUrl,
          classDays: e.batch.classDays,
          classStartTime: e.batch.classStartTime,
          classEndTime: e.batch.classEndTime,
        },
        money: e.money,
        discountNote: e.discountNote,
        payments: e.payments.map((p) => ({
          id: p.id,
          instalmentNo: p.instalmentNo,
          amount: p.amount.toString(),
          currency: p.currency,
          appliedAmount: p.appliedAmount.toString(),
          paidOn: p.paidOn,
          method: p.method,
          bankName: p.bankName,
          receiptNo: p.receiptNo,
          status: p.status,
          source: p.source,
          reviewNote: p.reviewNote,
          receipts: p.receipts.map((f) => ({ id: f.id, name: f.name, size: f.size })),
        })),
        refunds: e.refunds.map((r) => ({
          id: r.id,
          amount: r.amount.toString(),
          currency: r.currency,
          refundedOn: r.refundedOn,
          reason: r.reason,
        })),
        classes,
      };
    }),
  );
  const active = enrolments
    .filter((e) => e.status === "active")
    .map((e) => ({ courseId: e.course.id, batchId: e.batch.id }));
  const notices = await noticesForStudent(active);
  const nextUp =
    enrolments
      .flatMap((e) =>
        e.classes?.next
          ? [{ enrolmentId: e.id, course: e.course.name, batch: e.batch.code, cls: e.classes.next }]
          : [],
      )
      .sort((a, b) => a.cls.startsAt!.getTime() - b.cls.startsAt!.getTime())[0] ?? null;
  return {
    student: {
      id: profile.id,
      userId: profile.userId,
      fullName: profile.fullName,
      email: profile.email,
      whatsapp: profile.whatsapp,
      country: profile.country,
      city: profile.city,
      timezone: profile.timezone,
    },
    enrolments,
    notices,
    nextUp,
  };
}

export type PortalData = NonNullable<Awaited<ReturnType<typeof portalData>>>;
export type PortalEnrolment = PortalData["enrolments"][number];
