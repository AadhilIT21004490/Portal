import "server-only";
import type { RequestContext } from "@/server/auth/guards";
import { isUniqueViolation, prisma } from "@/server/db";
import type { CourseRow } from "@/server/services/courses";
import type { BatchInput } from "@/server/validation/courses";

/** Batches of class courses and sessions of the Mock Interview Program (FR-3.2, FR-3.3). */

export class BatchError extends Error {}

const live = { archivedAt: null };

const STATUS_ORDER = { running: 0, upcoming: 1, completed: 2 } as const;

/** Running first, then upcoming, then completed; newest start date first within each. */
export async function listBatches(courseId: string) {
  const rows = await prisma.batch.findMany({
    where: { courseId, ...live },
    orderBy: [{ startDate: { sort: "desc", nulls: "first" } }, { createdAt: "desc" }],
  });
  return rows.sort((a, b) => STATUS_ORDER[a.status] - STATUS_ORDER[b.status]);
}

export type BatchRow = Awaited<ReturnType<typeof listBatches>>[number];

/** A live batch of a live course, or null (the caller shows 404). */
export async function getBatch(courseId: string, batchId: string) {
  return prisma.batch.findFirst({
    where: { id: batchId, courseId, ...live, course: live },
    include: { course: true },
  });
}

function toData(course: CourseRow, input: BatchInput) {
  if (input.defaultPlan !== null && !course.plansAllowed.includes(input.defaultPlan))
    throw new BatchError("That payment plan is not allowed for this course");
  return {
    code: input.code,
    status: input.status,
    startDate: input.startDate,
    endDate: input.endDate,
    whatsappGroupUrl: input.whatsappGroupUrl,
    totalClasses: input.totalClasses,
    classDays: input.classDays,
    classStartTime: input.classStartTime,
    classEndTime: input.classEndTime,
    fee: input.fee,
    defaultPlan: input.defaultPlan,
  };
}

async function assertCodeFree(courseId: string, code: string, exceptId?: string) {
  const taken = await prisma.batch.findFirst({
    where: {
      courseId,
      code: { equals: code, mode: "insensitive" },
      ...live,
      ...(exceptId ? { NOT: { id: exceptId } } : {}),
    },
    select: { id: true },
  });
  if (taken) throw new BatchError(`${code} already exists in this course`);
}

export async function createBatch(ctx: RequestContext, course: CourseRow, input: BatchInput) {
  await assertCodeFree(course.id, input.code);
  try {
    return await ctx.db.batch.create({ data: { courseId: course.id, ...toData(course, input) } });
  } catch (e) {
    if (isUniqueViolation(e)) throw new BatchError(`${input.code} already exists in this course`);
    throw e;
  }
}

export async function updateBatch(
  ctx: RequestContext,
  course: CourseRow,
  batchId: string,
  input: BatchInput,
) {
  const batch = await getBatch(course.id, batchId);
  if (!batch) throw new BatchError("Not found");
  await assertCodeFree(course.id, input.code, batchId);
  try {
    return await ctx.db.batch.update({ where: { id: batchId }, data: toData(course, input) });
  } catch (e) {
    if (isUniqueViolation(e)) throw new BatchError(`${input.code} already exists in this course`);
    throw e;
  }
}

/** Close = mark Completed (FR-3.3). It can be reopened by editing its status. */
export async function closeBatch(ctx: RequestContext, courseId: string, batchId: string) {
  const batch = await getBatch(courseId, batchId);
  if (!batch) throw new BatchError("Not found");
  if (batch.status === "completed") return;
  await ctx.db.batch.update({ where: { id: batchId }, data: { status: "completed" } });
}

/**
 * Archive a batch created by mistake (NFR-5.3). Phase 3 adds a check that it
 * has no enrolments.
 */
export async function archiveBatch(ctx: RequestContext, courseId: string, batchId: string) {
  const batch = await getBatch(courseId, batchId);
  if (!batch) throw new BatchError("Not found");
  await ctx.db.batch.update({ where: { id: batchId }, data: { archivedAt: new Date() } });
}
