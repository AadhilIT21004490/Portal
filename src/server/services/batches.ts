import "server-only";
import { defaultDueDates } from "@/server/payments-math";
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

function toData(course: CourseRow, input: BatchInput) {
  if (input.defaultPlan !== null && !course.plansAllowed.includes(input.defaultPlan))
    throw new BatchError("That payment plan is not allowed for this course");
  return {
    code: input.code,
    status: input.status,
    startDate: input.startDate,
    endDate: input.endDate,
    whatsappGroupUrl: input.whatsappGroupUrl,
    firstDueDate: input.firstDueDate,
    secondDueDate: input.secondDueDate,
    finalDueDate: input.finalDueDate,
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
  let created;
  try {
    created = await ctx.db.batch.create({
      data: { courseId: course.id, ...toData(course, input) },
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
    updated = await ctx.db.batch.update({ where: { id: batchId }, data: toData(course, input) });
  } catch (e) {
    if (isUniqueViolation(e)) throw new BatchError(`${input.code} already exists in this course`);
    throw e;
  }
  await followBatchDueDates(ctx, batchId, batch, updated);
  return updated;
}

type DueDates = {
  firstDueDate: Date | null;
  secondDueDate: Date | null;
  finalDueDate: Date | null;
};

const sameDay = (a: Date | null, b: Date | null) =>
  (a?.getTime() ?? null) === (b?.getTime() ?? null);

/**
 * O-5: instalments still on the batch's old default date (or with none) move
 * to the new default; dates ACL changed for one student stay as they are.
 */
async function followBatchDueDates(
  ctx: RequestContext,
  batchId: string,
  before: DueDates,
  after: DueDates,
) {
  if (
    sameDay(before.firstDueDate, after.firstDueDate) &&
    sameDay(before.secondDueDate, after.secondDueDate) &&
    sameDay(before.finalDueDate, after.finalDueDate)
  )
    return;
  const asDefaults = (b: DueDates) => ({
    first: b.firstDueDate,
    second: b.secondDueDate,
    final: b.finalDueDate,
  });
  const enrolments = await prisma.enrolment.findMany({
    where: { batchId, ...live, status: "active" },
    include: { instalments: { where: live, orderBy: { number: "asc" } } },
  });
  for (const e of enrolments) {
    const oldDates = defaultDueDates(e.plan, asDefaults(before));
    const newDates = defaultDueDates(e.plan, asDefaults(after));
    for (const [idx, i] of e.instalments.entries()) {
      const next = newDates[idx] ?? null;
      if (
        (i.dueDate === null || sameDay(i.dueDate, oldDates[idx] ?? null)) &&
        !sameDay(i.dueDate, next)
      )
        await ctx.db.instalment.update({ where: { id: i.id }, data: { dueDate: next } });
    }
  }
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
