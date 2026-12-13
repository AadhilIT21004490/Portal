import "server-only";
import type { RequestContext } from "@/server/auth/guards";
import { isUniqueViolation, prisma } from "@/server/db";
import type { CourseRow } from "@/server/services/courses";
import { ensureAssessments } from "@/server/services/assessments";
import { fillClassesFromSyllabus } from "@/server/services/classes";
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

function toData(input: BatchInput) {
  return {
    code: input.code,
    status: input.status,
    startDate: input.startDate,
    endDate: input.endDate,
    whatsappGroupUrl: input.whatsappGroupUrl,
    feeDueDate: input.feeDueDate,
    totalClasses: input.totalClasses,
    classDays: input.classDays,
    classStartTime: input.classStartTime,
    classEndTime: input.classEndTime,
    fee: input.fee,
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
  let created;
  try {
    created = await ctx.db.batch.create({
      data: { courseId: course.id, ...toData(input) },
    });
  } catch (e) {
    if (isUniqueViolation(e)) throw new BatchError(`${input.code} already exists in this course`);
    throw e;
  }
  // FR-5.1: the class calendar starts pre-filled from the course syllabus.
  if (course.grouping === "batch") await fillClassesFromSyllabus(ctx, created.id);
  if (course.hasAssessments) await ensureAssessments(ctx.db, created.id);
  return created;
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
  let updated;
  try {
    updated = await ctx.db.batch.update({ where: { id: batchId }, data: toData(input) });
  } catch (e) {
    if (isUniqueViolation(e)) throw new BatchError(`${input.code} already exists in this course`);
    throw e;
  }
  await followBatchDueDate(ctx, batchId, batch.feeDueDate, updated.feeDueDate);
  return updated;
}

const sameDay = (a: Date | null, b: Date | null) =>
  (a?.getTime() ?? null) === (b?.getTime() ?? null);

/**
 * O-5: course fees still on the batch's old due date (or with none) move to
 * the new one; dates ACL changed for one student stay as they are.
 */
async function followBatchDueDate(
  ctx: RequestContext,
  batchId: string,
  before: Date | null,
  after: Date | null,
) {
  if (sameDay(before, after)) return;
  const rows = await prisma.instalment.findMany({
    where: { ...live, enrolment: { batchId, ...live, status: "active" } },
  });
  for (const i of rows)
    if (i.dueDate === null || sameDay(i.dueDate, before))
      await ctx.db.instalment.update({
        where: { id: i.id },
        data: { dueDate: after, dueSoonSentAt: null, overdueSentAt: null },
      });
}

/** Close = mark Completed (FR-3.3). It can be reopened by editing its status. */
export async function closeBatch(ctx: RequestContext, courseId: string, batchId: string) {
  const batch = await getBatch(courseId, batchId);
  if (!batch) throw new BatchError("Not found");
  if (batch.status === "completed") return;
  await ctx.db.batch.update({ where: { id: batchId }, data: { status: "completed" } });
}

/** Archive a batch created by mistake (NFR-5.3); only while nobody is enrolled in it. */
export async function archiveBatch(ctx: RequestContext, courseId: string, batchId: string) {
  const batch = await getBatch(courseId, batchId);
  if (!batch) throw new BatchError("Not found");
  const enrolled = await prisma.enrolment.count({ where: { batchId, ...live } });
  if (enrolled)
    throw new BatchError(
      `${batch.code} has ${enrolled} enrolment${enrolled === 1 ? "" : "s"}. Move them first, or close it instead.`,
    );
  await ctx.db.batch.update({ where: { id: batchId }, data: { archivedAt: new Date() } });
}
