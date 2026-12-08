import "server-only";
import { prisma } from "@/server/db";
import { classSlots, groupByMonth } from "@/server/class-schedule";
import { listClasses } from "@/server/services/classes";
import { NOTICE_ATTACHMENT } from "@/server/services/notices";
import { studentProfile } from "@/server/services/students";
import { classStatus } from "@/server/status";
import { enrolmentAssessments } from "@/server/services/assessments";
import { CANDIDATE_MATERIAL, filesByOwner, mocksOfEnrolments } from "@/server/services/mocks";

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
  // FR-15.8: active candidates' mocks and study materials. Interview files and
  // ACL's notes stay out; the report and a shared score sheet appear once sent.
  const mockIds = profile.enrolments
    .filter((e) => e.status === "active" && e.batch.course.type === "mock_interview")
    .map((e) => e.id);
  const [mocksBy, materialsBy] = await Promise.all([
    mocksOfEnrolments(mockIds, now),
    filesByOwner(CANDIDATE_MATERIAL, mockIds),
  ]);
  const mocksFor = (enrolmentId: string, bought: number | null) =>
    Array.from({ length: Math.min(3, bought ?? 0) }, (_, i) => {
      const m = mocksBy.get(enrolmentId)?.find((x) => x.number === i + 1);
      const sent = !!m?.reportSentAt;
      return {
        number: i + 1,
        mock: m
          ? {
              id: m.id,
              kind: m.kind,
              interviewer: m.interviewer,
              startsAt: m.startsAt,
              teamsLink: m.teamsLink,
              status: m.status,
              state: classStatus(m.startsAt, now),
              report: sent ? m.report : null,
              score: sent && m.score?.published ? m.score : null,
            }
          : null,
      };
    });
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
        mocks: mockIds.includes(e.id) ? mocksFor(e.id, e.mockPackage) : null,
        materials: mockIds.includes(e.id) ? (materialsBy.get(e.id) ?? []) : null,
        // FR-15.9: the six module assessments, for active students of a course with them.
        assessments:
          e.status === "active" && course.hasAssessments && isClassCourse
            ? await enrolmentAssessments(
                { id: e.id, batchId: e.batchId, userId: profile.userId },
                now,
              )
            : null,
      };
    }),
  );
  const active = enrolments
    .filter((e) => e.status === "active")
    .map((e) => ({ courseId: e.course.id, batchId: e.batch.id }));
  const notices = await noticesForStudent(active);
  // FR-15.1: the next class or mock across every active enrolment.
  const nextUp =
    enrolments
      .flatMap((e): NextUp[] => {
        const base = { enrolmentId: e.id, course: e.course.name, batch: e.batch.code };
        const items: NextUp[] = [];
        const c = e.classes?.next;
        if (c)
          items.push({
            ...base,
            kind: "class",
            title: `Class ${String(c.number).padStart(2, "0")}${c.topic ? `: ${c.topic}` : ""}`,
            startsAt: c.startsAt!,
            today: c.state === "today",
            link: c.meetingLink,
          });
        for (const slot of e.mocks ?? []) {
          const m = slot.mock;
          if (!m?.startsAt || m.status !== "scheduled" || m.state === "done") continue;
          items.push({
            ...base,
            kind: "mock",
            title: `Mock ${slot.number}${m.kind ? `: ${m.kind}` : ""}`,
            startsAt: m.startsAt,
            today: m.state === "today",
            link: m.teamsLink,
          });
        }
        return items;
      })
      .sort((a, b) => a.startsAt.getTime() - b.startsAt.getTime())[0] ?? null;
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

export interface NextUp {
  enrolmentId: string;
  course: string;
  batch: string;
  kind: "class" | "mock";
  title: string;
  startsAt: Date;
  today: boolean;
  link: string | null;
}

export type PortalData = NonNullable<Awaited<ReturnType<typeof portalData>>>;
export type PortalEnrolment = PortalData["enrolments"][number];

/** Which course-specific portal tabs a student user has (FR-15.2, FR-15.8, FR-15.9). */
export async function portalSections(userId: string) {
  const rows = await prisma.enrolment.findMany({
    where: { status: "active", ...live, student: { userId, ...live }, batch: live },
    select: {
      batch: {
        select: { course: { select: { grouping: true, type: true, hasAssessments: true } } },
      },
    },
  });
  const courses = rows.map((r) => r.batch.course);
  return {
    classes: courses.some((c) => c.grouping === "batch"),
    mocks: courses.some((c) => c.type === "mock_interview"),
    assessments: courses.some((c) => c.hasAssessments && c.grouping === "batch"),
  };
}
