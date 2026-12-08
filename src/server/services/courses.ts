import "server-only";
import type { CourseTone } from "@/components/kit/tones";
import { Prisma } from "@/generated/prisma/client";
import type { RequestContext } from "@/server/auth/guards";
import { isUniqueViolation, prisma, TX_OPTIONS, writeAudit } from "@/server/db";
import { batchMoney, overdueStudentsByCourse, sumBatchMoney } from "@/server/services/payments";
import { studentCountsByBatch } from "@/server/services/students";
import type { CourseInput } from "@/server/validation/courses";

/** Courses (FR-2.1, FR-2.5, FR-3.1). Only src/server touches the database. */

export class CourseError extends Error {}

const live = { archivedAt: null };

export async function listCourses() {
  return prisma.course.findMany({ where: live, orderBy: { createdAt: "asc" } });
}

/** Live courses with their live batches, for filters and per-course cards. */
export async function coursesWithBatches() {
  return prisma.course.findMany({
    where: live,
    orderBy: { createdAt: "asc" },
    include: { batches: { where: live, orderBy: { createdAt: "asc" } } },
  });
}

export async function getCourse(id: string) {
  return prisma.course.findFirst({ where: { id, ...live } });
}

export type CourseRow = NonNullable<Awaited<ReturnType<typeof getCourse>>>;

/** One dashboard tile per course (FR-2.1): students, and students with an overdue instalment. */
export async function dashboardTiles() {
  const courses = await prisma.course.findMany({
    where: live,
    orderBy: { createdAt: "asc" },
    include: {
      batches: {
        where: live,
        select: { id: true, code: true, status: true, startDate: true },
        orderBy: [{ startDate: "desc" }, { createdAt: "desc" }],
      },
    },
  });
  const [counts, overdue] = await Promise.all([
    studentCountsByBatch(courses.flatMap((c) => c.batches.map((b) => b.id))),
    overdueStudentsByCourse(),
  ]);
  return courses.map((c) => ({
    id: c.id,
    name: c.name,
    code: c.code,
    tone: c.colour as CourseTone,
    grouping: c.grouping,
    groupCount: c.batches.length,
    runningGroups: c.batches.filter((b) => b.status === "running").map((b) => b.code),
    studentCount: c.batches.reduce((n, b) => n + (counts.get(b.id) ?? 0), 0),
    overdueCount: overdue.get(c.id) ?? 0,
  }));
}

/**
 * Course page summary boxes (FR-3.1), in the course currency. The same
 * per-batch figures as All payments and the batch lists (payments service).
 */
export async function courseSummary(course: CourseRow) {
  const [batchCount, money] = await Promise.all([
    prisma.batch.count({ where: { courseId: course.id, ...live } }),
    batchMoney({ courseId: course.id }),
  ]);
  const t = sumBatchMoney(money);
  return {
    batchCount,
    studentCount: t.students,
    totalFee: t.net,
    paid: t.paid,
    outstanding: t.outstanding,
  };
}

function toData(input: CourseInput) {
  return {
    name: input.name,
    code: input.code,
    description: input.description,
    type: input.type,
    grouping: input.grouping,
    currency: input.currency,
    defaultFee: input.defaultFee,
    plansAllowed: input.plansAllowed,
    defaultPlan: input.defaultPlan,
    colour: input.colour,
    hasAssessments: input.hasAssessments,
    moduleNames: input.moduleNames,
    // SQL NULL for class courses (a CHECK ties mock_prices to the mock type).
    mockPrices: input.mockPrices ?? Prisma.DbNull,
  };
}

async function assertCodeFree(code: string, exceptId?: string) {
  const taken = await prisma.course.findFirst({
    where: { code, ...live, ...(exceptId ? { NOT: { id: exceptId } } : {}) },
    select: { name: true },
  });
  if (taken) throw new CourseError(`The code ${code} is already used by ${taken.name}`);
}

export async function createCourse(ctx: RequestContext, input: CourseInput) {
  await assertCodeFree(input.code);
  try {
    return await ctx.db.course.create({ data: toData(input) });
  } catch (e) {
    if (isUniqueViolation(e)) throw new CourseError(`The code ${input.code} is already used`);
    throw e;
  }
}

export async function updateCourse(ctx: RequestContext, id: string, input: CourseInput) {
  const course = await getCourse(id);
  if (!course) throw new CourseError("Course not found");
  if (course.type !== input.type) {
    const batches = await prisma.batch.count({ where: { courseId: id, ...live } });
    if (batches > 0)
      throw new CourseError(
        `This course already has ${course.grouping === "batch" ? "batches" : "sessions"}, so its kind cannot change`,
      );
  }
  await assertCodeFree(input.code, id);
  try {
    return await ctx.db.course.update({
      where: { id },
      data: toData(input),
    });
  } catch (e) {
    if (isUniqueViolation(e)) throw new CourseError(`The code ${input.code} is already used`);
    throw e;
  }
}

async function liveBatchIds(courseId: string) {
  const rows = await prisma.batch.findMany({ where: { courseId, ...live }, select: { id: true } });
  return rows.map((b) => b.id);
}

/** What deleting a course takes with it, shown in the confirm dialog. */
export async function courseDeleteImpact(courseId: string) {
  const batchIds = await liveBatchIds(courseId);
  const inBatches = { batchId: { in: batchIds }, ...live };
  const [students, payments, applications] = await Promise.all([
    prisma.enrolment.count({ where: inBatches }),
    prisma.payment.count({ where: { ...live, status: "confirmed", enrolment: inBatches } }),
    prisma.registration.count({ where: { ...inBatches, status: "new" } }),
  ]);
  return { batches: batchIds.length, students, payments, applications };
}
export type CourseDeleteImpact = Awaited<ReturnType<typeof courseDeleteImpact>>;

/**
 * Delete a course (NFR-5.3: archive, never remove). Archives the course, its batches or
 * sessions, their enrolments and pending applications in one transaction. Classes,
 * assessments and mocks hang off the batches and enrolments, so every view drops them;
 * the enrolments' payments leave Finance and All payments. The admin must type the code.
 */
export async function deleteCourse(ctx: RequestContext, id: string, confirmCode: string) {
  const course = await getCourse(id);
  if (!course) throw new CourseError("Course not found");
  if (confirmCode.trim().toUpperCase() !== course.code.toUpperCase())
    throw new CourseError(`Type the course code ${course.code} to confirm`);
  const impact = await courseDeleteImpact(id);
  const now = new Date();
  await ctx.db.$transaction(async (tx) => {
    const batchIds = (
      await tx.batch.findMany({ where: { courseId: id, ...live }, select: { id: true } })
    ).map((b) => b.id);
    const inBatches = { batchId: { in: batchIds }, ...live };
    await tx.registration.updateMany({
      where: { ...inBatches, status: "new" },
      data: { archivedAt: now },
    });
    await tx.enrolment.updateMany({ where: inBatches, data: { archivedAt: now } });
    await tx.batch.updateMany({ where: { id: { in: batchIds } }, data: { archivedAt: now } });
    await tx.course.update({ where: { id }, data: { archivedAt: now } });
  }, TX_OPTIONS);
  await writeAudit(
    { userId: ctx.user.id, ip: ctx.ip },
    {
      action: "course_delete",
      entity: "Course",
      entityId: id,
      before: { code: course.code, ...impact },
    },
  );
  return impact;
}
