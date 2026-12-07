import "server-only";
import type { RequestContext } from "@/server/auth/guards";
import { isUniqueViolation, prisma } from "@/server/db";

/**
 * Per-course syllabus (FR-3.4) with pre-uploaded materials per class number
 * (FR-5.2). Materials are File rows with owner type "syllabus_material" and the
 * syllabus item id as owner; Phase 5 shows them in each batch's class calendar.
 */

export class SyllabusError extends Error {}

export const SYLLABUS_MATERIAL = "syllabus_material";

const live = { archivedAt: null };

export async function listSyllabus(courseId: string) {
  const items = await prisma.syllabusItem.findMany({
    where: { courseId, ...live },
    orderBy: { number: "asc" },
  });
  const files = items.length
    ? await prisma.file.findMany({
        where: {
          ownerType: SYLLABUS_MATERIAL,
          ownerId: { in: items.map((i) => i.id) },
          status: "ready",
          ...live,
        },
        orderBy: { createdAt: "asc" },
        select: { id: true, ownerId: true, name: true, size: true, mime: true },
      })
    : [];
  return items.map((item) => ({
    ...item,
    materials: files.filter((f) => f.ownerId === item.id),
  }));
}

export async function syllabusCount(courseId: string) {
  return prisma.syllabusItem.count({ where: { courseId, ...live } });
}

export async function nextSyllabusNumber(courseId: string) {
  const top = await prisma.syllabusItem.findFirst({
    where: { courseId, ...live },
    orderBy: { number: "desc" },
    select: { number: true },
  });
  return (top?.number ?? 0) + 1;
}

async function liveItem(id: string) {
  const item = await prisma.syllabusItem.findFirst({ where: { id, ...live } });
  if (!item) throw new SyllabusError("Syllabus item not found");
  return item;
}

/** Add one or more topics. Numbers already in use are refused, not shifted. */
export async function addSyllabusItems(
  ctx: RequestContext,
  courseId: string,
  items: { number: number; topic: string }[],
) {
  if (items.length === 0) throw new SyllabusError("Enter at least one topic");
  if (items.length > 200) throw new SyllabusError("Add at most 200 topics at a time");
  const numbers = items.map((i) => i.number);
  if (new Set(numbers).size !== numbers.length)
    throw new SyllabusError("Each class number can appear only once");
  const taken = await prisma.syllabusItem.findMany({
    where: { courseId, number: { in: numbers }, ...live },
    select: { number: true },
  });
  if (taken.length)
    throw new SyllabusError(
      `Class ${taken.map((t) => String(t.number).padStart(2, "0")).join(", ")} already exists`,
    );
  try {
    for (const item of items) {
      await ctx.db.syllabusItem.create({ data: { courseId, ...item } });
    }
  } catch (e) {
    if (isUniqueViolation(e)) throw new SyllabusError("That class number already exists");
    throw e;
  }
}

export async function updateSyllabusItem(
  ctx: RequestContext,
  courseId: string,
  id: string,
  data: { number: number; topic: string },
) {
  const item = await liveItem(id);
  if (item.courseId !== courseId) throw new SyllabusError("Syllabus item not found");
  try {
    await ctx.db.syllabusItem.update({ where: { id }, data });
  } catch (e) {
    if (isUniqueViolation(e))
      throw new SyllabusError(`Class ${String(data.number).padStart(2, "0")} already exists`);
    throw e;
  }
}

/** Archive a topic and its pre-uploaded materials (NFR-5.3). */
export async function archiveSyllabusItem(ctx: RequestContext, courseId: string, id: string) {
  const item = await liveItem(id);
  if (item.courseId !== courseId) throw new SyllabusError("Syllabus item not found");
  const now = new Date();
  await ctx.db.syllabusItem.update({ where: { id }, data: { archivedAt: now } });
  await ctx.db.file.updateMany({
    where: { ownerType: SYLLABUS_MATERIAL, ownerId: id, ...live },
    data: { archivedAt: now },
  });
}

/** Remove (archive) one pre-uploaded material from a course's syllabus. */
export async function archiveSyllabusMaterial(
  ctx: RequestContext,
  courseId: string,
  fileId: string,
) {
  const file = await prisma.file.findFirst({
    where: { id: fileId, ownerType: SYLLABUS_MATERIAL, ...live },
  });
  if (!file?.ownerId) throw new SyllabusError("File not found");
  const item = await liveItem(file.ownerId);
  if (item.courseId !== courseId) throw new SyllabusError("File not found");
  await ctx.db.file.update({ where: { id: fileId }, data: { archivedAt: new Date() } });
}
