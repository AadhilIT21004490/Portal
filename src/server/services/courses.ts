import "server-only";
import type { CourseTone } from "@/components/kit/tones";
import { Prisma } from "@/generated/prisma/client";
import { fromCents, toCents } from "@/lib/money";
import type { RequestContext } from "@/server/auth/guards";
import { isUniqueViolation, prisma } from "@/server/db";
import { subtractMoney } from "@/server/payments-math";
import { studentCountsByBatch } from "@/server/services/students";
import type { CourseInput } from "@/server/validation/courses";

/** Courses (FR-2.1, FR-2.5, FR-3.1). Only src/server touches the database. */

export class CourseError extends Error {}

const live = { archivedAt: null };

export async function listCourses() {
  return prisma.course.findMany({ where: live, orderBy: { createdAt: "asc" } });
}

export async function getCourse(id: string) {
  return prisma.course.findFirst({ where: { id, ...live } });
}

export type CourseRow = NonNullable<Awaited<ReturnType<typeof getCourse>>>;

/**
 * One dashboard tile per course (FR-2.1). Overdue counts need instalment due
 * dates, which Phase 4 sets; until then they are 0.
 */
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
  const counts = await studentCountsByBatch(courses.flatMap((c) => c.batches.map((b) => b.id)));
  return courses.map((c) => ({
    id: c.id,
    name: c.name,
    code: c.code,
    tone: c.colour as CourseTone,
    grouping: c.grouping,
    groupCount: c.batches.length,
    runningGroups: c.batches.filter((b) => b.status === "running").map((b) => b.code),
    studentCount: c.batches.reduce((n, b) => n + (counts.get(b.id) ?? 0), 0),
    overdueCount: 0,
  }));
}

/**
 * Course page summary boxes (FR-3.1), in the course currency. Sums run in SQL
 * (NFR-5.1): net fee = fees minus discounts of active enrolments; paid =
 * confirmed payments counted in the enrolment currency.
 */
export async function courseSummary(course: CourseRow) {
  const enrolmentWhere = {
    ...live,
    status: "active" as const,
    batch: { courseId: course.id, ...live },
  };
  const [batchCount, studentCount, fees, paid] = await Promise.all([
    prisma.batch.count({ where: { courseId: course.id, ...live } }),
    prisma.enrolment.count({ where: enrolmentWhere }),
    prisma.enrolment.aggregate({
      where: enrolmentWhere,
      _sum: { fee: true, discountAmount: true },
    }),
    prisma.payment.aggregate({
      where: { ...live, status: "confirmed", enrolment: enrolmentWhere },
      _sum: { appliedAmount: true },
    }),
  ]);
  const totalFee = subtractMoney(
    (fees._sum.fee ?? "0").toString(),
    (fees._sum.discountAmount ?? "0").toString(),
  );
  const paidSum = (paid._sum.appliedAmount ?? "0").toString();
  const outstanding = subtractMoney(totalFee, paidSum);
  return {
    batchCount,
    studentCount,
    totalFee,
    paid: fromCents(toCents(paidSum)),
    outstanding: toCents(outstanding) < 0n ? "0.00" : outstanding,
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

/** Archive a course with no live batches (NFR-5.3). Its code becomes free again. */
export async function archiveCourse(ctx: RequestContext, id: string) {
  const course = await getCourse(id);
  if (!course) throw new CourseError("Course not found");
  const batches = await prisma.batch.count({ where: { courseId: id, ...live } });
  if (batches > 0)
    throw new CourseError(
      `Archive its ${batches} ${course.grouping === "batch" ? "batch(es)" : "session(s)"} first`,
    );
  await ctx.db.course.update({ where: { id }, data: { archivedAt: new Date() } });
}
