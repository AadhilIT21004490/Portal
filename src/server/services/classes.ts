import "server-only";
import type { RequestContext } from "@/server/auth/guards";
import { later } from "@/server/background";
import { classLabel, scheduleDates } from "@/server/class-schedule";
import { isUniqueViolation, prisma, TX_OPTIONS } from "@/server/db";
import { sendTemplate } from "@/server/email/send";
import { env } from "@/server/env";
import { formatDateTime } from "@/lib/dates";
import { notify } from "@/server/services/notifications";
import { SYLLABUS_MATERIAL } from "@/server/services/syllabus";
import type { ClassDetailsInput, ClassScheduleInput } from "@/server/validation/classes";

/**
 * Class calendar and materials (FR-5.1 to FR-5.6). Classes belong to one
 * batch; "all batches" copies details to the class of the same number in the
 * course's other live batches.
 */

export class ClassError extends Error {}

export const CLASS_MATERIAL = "class_material";
export const MAX_CLASS_FILES = 10;
export const STUDENT_CLASSES_LINK = "/portal/classes";

const live = { archivedAt: null };

/** Classes of a batch with their own files and the syllabus files for their number. */
export async function listClasses(batchId: string) {
  const classes = await prisma.classSession.findMany({
    where: { batchId, ...live },
    orderBy: { number: "asc" },
  });
  const classIds = classes.map((c) => c.id);
  const syllabusIds = classes.flatMap((c) => (c.syllabusItemId ? [c.syllabusItemId] : []));
  const files = classes.length
    ? await prisma.file.findMany({
        where: {
          status: "ready",
          ...live,
          OR: [
            { ownerType: CLASS_MATERIAL, ownerId: { in: classIds } },
            ...(syllabusIds.length
              ? [{ ownerType: SYLLABUS_MATERIAL, ownerId: { in: syllabusIds } }]
              : []),
          ],
        },
        orderBy: { createdAt: "asc" },
        select: { id: true, ownerType: true, ownerId: true, name: true, size: true },
      })
    : [];
  return classes.map((c) => ({
    ...c,
    files: files.filter((f) => f.ownerType === CLASS_MATERIAL && f.ownerId === c.id),
    syllabusFiles: files.filter(
      (f) => f.ownerType === SYLLABUS_MATERIAL && f.ownerId === c.syllabusItemId,
    ),
  }));
}

async function liveClass(classId: string) {
  const cls = await prisma.classSession.findFirst({
    where: { id: classId, ...live, batch: { archivedAt: null } },
    include: { batch: { include: { course: true } } },
  });
  if (!cls) throw new ClassError("Class not found");
  return cls;
}

async function liveBatch(batchId: string) {
  const batch = await prisma.batch.findFirst({
    where: { id: batchId, ...live, course: { archivedAt: null } },
    include: { course: true },
  });
  if (!batch) throw new ClassError("Batch not found");
  if (batch.course.grouping !== "batch") throw new ClassError("Sessions have no class calendar");
  return batch;
}

/**
 * FR-5.1, FR-3.4: create the classes the syllabus lists that the batch does not
 * have yet, dated from the batch's start date, class days and times. Existing
 * classes are left alone. Returns how many were added.
 */
export async function fillClassesFromSyllabus(ctx: RequestContext, batchId: string) {
  const batch = await liveBatch(batchId);
  const [syllabus, existing] = await Promise.all([
    prisma.syllabusItem.findMany({
      where: { courseId: batch.courseId, ...live },
      orderBy: { number: "asc" },
    }),
    prisma.classSession.findMany({ where: { batchId, ...live }, select: { number: true } }),
  ]);
  const have = new Set(existing.map((c) => c.number));
  const missing = syllabus.filter((s) => !have.has(s.number));
  if (!missing.length) return 0;
  const top = Math.max(batch.totalClasses ?? 0, ...syllabus.map((s) => s.number));
  const dates = scheduleDates(batch, top);
  await ctx.db.$transaction(async (tx) => {
    for (const s of missing) {
      const when = dates[s.number - 1];
      await tx.classSession.create({
        data: {
          batchId,
          number: s.number,
          topic: s.topic,
          syllabusItemId: s.id,
          startsAt: when?.startsAt ?? null,
          endsAt: when?.endsAt ?? null,
        },
      });
    }
  }, TX_OPTIONS);
  return missing.length;
}

/** FR-5.3: an upload to an empty slot creates the class; its date can stay blank. */
export async function ensureClass(ctx: RequestContext, batchId: string, number: number) {
  const batch = await liveBatch(batchId);
  if (!Number.isInteger(number) || number < 1 || number > 500)
    throw new ClassError("Choose a class number from 1 to 500");
  const found = await prisma.classSession.findFirst({
    where: { batchId, number, ...live },
    select: { id: true },
  });
  if (found) return found.id;
  const syllabus = await prisma.syllabusItem.findFirst({
    where: { courseId: batch.courseId, number, ...live },
  });
  try {
    const created = await ctx.db.classSession.create({
      data: {
        batchId,
        number,
        topic: syllabus?.topic ?? null,
        syllabusItemId: syllabus?.id ?? null,
      },
    });
    return created.id;
  } catch (e) {
    // Two uploads to the same empty slot at once: use the one that won.
    if (!isUniqueViolation(e)) throw e;
    const again = await prisma.classSession.findFirst({
      where: { batchId, number, ...live },
      select: { id: true },
    });
    if (!again) throw e;
    return again.id;
  }
}

/**
 * Topic, meeting link, lecturer, notes and links (FR-5.5, FR-5.6). With
 * allBatches the same details go to this class number in every live batch of
 * the course (dates stay each batch's own). Returns how many other batches changed.
 */
export async function updateClassDetails(
  ctx: RequestContext,
  classId: string,
  input: ClassDetailsInput,
) {
  const cls = await liveClass(classId);
  const data = {
    topic: input.topic ?? null,
    meetingLink: input.meetingLink ?? null,
    lecturer: input.lecturer ?? null,
    notes: input.notes ?? null,
    links: input.links,
  };
  await ctx.db.classSession.update({ where: { id: classId }, data });
  if (!input.allBatches) return 0;
  const others = await prisma.classSession.findMany({
    where: {
      number: cls.number,
      id: { not: classId },
      ...live,
      batch: { courseId: cls.batch.courseId, archivedAt: null },
    },
    select: { id: true },
  });
  for (const o of others) await ctx.db.classSession.update({ where: { id: o.id }, data });
  return others.length;
}

/** Active students of a batch, for notices and reschedule emails. */
export async function batchStudents(batchId: string) {
  const rows = await prisma.enrolment.findMany({
    where: { batchId, status: "active", ...live, student: { archivedAt: null } },
    select: {
      student: {
        select: {
          fullName: true,
          user: { select: { id: true, email: true, active: true, archivedAt: true } },
        },
      },
    },
  });
  return rows
    .filter((r) => r.student.user.active && !r.student.user.archivedAt)
    .map((r) => ({
      userId: r.student.user.id,
      email: r.student.user.email,
      name: r.student.fullName,
    }));
}

/**
 * Set or change a class's date and time (FR-5.4). Changing a date that was
 * already set marks it rescheduled. With notify, every active student of the
 * batch gets a portal notification now and an email just after the response.
 * Returns how many students were told.
 */
export async function scheduleClass(
  ctx: RequestContext,
  classId: string,
  input: ClassScheduleInput,
) {
  const cls = await liveClass(classId);
  const moved = !!cls.startsAt && cls.startsAt.getTime() !== input.startsAt.getTime();
  await ctx.db.classSession.update({
    where: { id: classId },
    data: {
      startsAt: input.startsAt,
      endsAt: input.endsAt,
      ...(moved ? { rescheduledAt: new Date() } : {}),
    },
  });
  if (!input.notify) return 0;

  const students = await batchStudents(cls.batchId);
  const label = classLabel(cls.number);
  const when = formatDateTime(input.startsAt);
  const course = cls.batch.course.name;
  const batchCode = cls.batch.code;
  await notify(
    students.map((s) => s.userId),
    {
      type: moved ? "class_rescheduled" : "class_scheduled",
      title: moved ? `${label} moved to ${when}` : `${label} is on ${when}`,
      body: `${course} ${batchCode}${cls.topic ? `: ${cls.topic}` : ""}`,
      link: STUDENT_CLASSES_LINK,
    },
  );
  const appUrl = env().APP_URL;
  later(`class ${classId} emails`, async () => {
    for (const s of students) {
      try {
        await sendTemplate("class_rescheduled", s.email, {
          name: s.name,
          class: cls.topic ? `${label} (${cls.topic})` : label,
          course,
          batch: batchCode,
          when,
          action_url: `${appUrl}${STUDENT_CLASSES_LINK}`,
        });
      } catch (e) {
        console.error(`[classes] email to a student of batch ${cls.batchId} failed`, e);
      }
    }
  });
  return students.length;
}

/** Clear a class's date (back to "Date not set"). */
export async function clearClassDate(ctx: RequestContext, classId: string) {
  await liveClass(classId);
  await ctx.db.classSession.update({
    where: { id: classId },
    data: { startsAt: null, endsAt: null },
  });
}

/** Archive a class and its own files (NFR-5.3). Syllabus files stay with the syllabus. */
export async function archiveClass(ctx: RequestContext, classId: string) {
  await liveClass(classId);
  const now = new Date();
  await ctx.db.$transaction(async (tx) => {
    await tx.classSession.update({ where: { id: classId }, data: { archivedAt: now } });
    await tx.file.updateMany({
      where: { ownerType: CLASS_MATERIAL, ownerId: classId, ...live },
      data: { archivedAt: now },
    });
  }, TX_OPTIONS);
}

/** Archive one material of a class. */
export async function archiveClassFile(ctx: RequestContext, classId: string, fileId: string) {
  await liveClass(classId);
  const file = await prisma.file.findFirst({
    where: { id: fileId, ownerType: CLASS_MATERIAL, ownerId: classId, ...live },
    select: { id: true },
  });
  if (!file) throw new ClassError("File not found");
  await ctx.db.file.update({ where: { id: fileId }, data: { archivedAt: new Date() } });
}
