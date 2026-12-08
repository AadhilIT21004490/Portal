"use server";

import { revalidatePath } from "next/cache";
import { z } from "zod";
import { fail, ok, zodFieldErrors, type ActionResult } from "@/lib/action-result";
import { requireAdmin } from "@/server/auth/guards";
import {
  archiveBatch,
  BatchError,
  closeBatch,
  createBatch,
  updateBatch,
} from "@/server/services/batches";
import {
  deleteCourse,
  CourseError,
  createCourse,
  getCourse,
  updateCourse,
} from "@/server/services/courses";
import {
  addSyllabusItems,
  archiveSyllabusItem,
  archiveSyllabusMaterial,
  nextSyllabusNumber,
  SyllabusError,
  updateSyllabusItem,
} from "@/server/services/syllabus";
import {
  parseBatchForm,
  parseCourseForm,
  parseTopicLines,
  syllabusItemSchema,
} from "@/server/validation/courses";

/** Courses, syllabus and batches (FR-2.5, FR-3.3, FR-3.4). Every action checks the admin first (NFR-1.3). */

const uuid = z.uuid();
const KNOWN_ERRORS = [CourseError, BatchError, SyllabusError];

/** Success carries an id the form may navigate to. */
export type IdResult = ActionResult & { id?: string };

async function run<T>(fn: () => Promise<T>): Promise<{ value: T } | { error: string }> {
  try {
    return { value: await fn() };
  } catch (e) {
    if (KNOWN_ERRORS.some((E) => e instanceof E)) return { error: (e as Error).message };
    throw e;
  }
}

async function courseOr404(courseId: string) {
  if (!uuid.safeParse(courseId).success) return null;
  return getCourse(courseId);
}

function refreshCourse(courseId: string) {
  revalidatePath("/admin");
  revalidatePath(`/admin/courses/${courseId}`, "layout");
}

// ---------------------------------------------------------------------------
// Courses
// ---------------------------------------------------------------------------

export async function createCourseAction(form: FormData): Promise<IdResult> {
  const ctx = await requireAdmin();
  const parsed = parseCourseForm(form);
  if (!parsed.success) return fail("Check the details", zodFieldErrors(parsed.error.issues));
  const r = await run(() => createCourse(ctx, parsed.data));
  if ("error" in r) return fail(r.error);
  revalidatePath("/admin");
  return { ...ok(`${parsed.data.name} added`), id: r.value.id };
}

export async function updateCourseAction(courseId: string, form: FormData): Promise<IdResult> {
  const ctx = await requireAdmin();
  if (!uuid.safeParse(courseId).success) return fail("Course not found");
  const parsed = parseCourseForm(form);
  if (!parsed.success) return fail("Check the details", zodFieldErrors(parsed.error.issues));
  const r = await run(() => updateCourse(ctx, courseId, parsed.data));
  if ("error" in r) return fail(r.error);
  refreshCourse(courseId);
  return { ...ok("Course saved"), id: courseId };
}

export async function deleteCourseAction(
  courseId: string,
  confirmCode: string,
): Promise<ActionResult> {
  const ctx = await requireAdmin();
  if (!uuid.safeParse(courseId).success) return fail("Course not found");
  if (typeof confirmCode !== "string" || confirmCode.length > 50)
    return fail("Type the course code to confirm");
  const r = await run(() => deleteCourse(ctx, courseId, confirmCode));
  if ("error" in r) return fail(r.error);
  revalidatePath("/admin", "layout");
  return ok("Course deleted");
}

// ---------------------------------------------------------------------------
// Syllabus
// ---------------------------------------------------------------------------

export async function addSyllabusItemAction(
  courseId: string,
  form: FormData,
): Promise<ActionResult> {
  const ctx = await requireAdmin();
  if (!(await courseOr404(courseId))) return fail("Course not found");
  const parsed = syllabusItemSchema.safeParse(Object.fromEntries(form));
  if (!parsed.success) return fail("Check the details", zodFieldErrors(parsed.error.issues));
  const r = await run(() => addSyllabusItems(ctx, courseId, [parsed.data]));
  if ("error" in r) return fail(r.error);
  refreshCourse(courseId);
  return ok(`Class ${String(parsed.data.number).padStart(2, "0")} added`);
}

export async function addSyllabusTopicsAction(
  courseId: string,
  form: FormData,
): Promise<ActionResult> {
  const ctx = await requireAdmin();
  if (!(await courseOr404(courseId))) return fail("Course not found");
  const text = String(form.get("topics") ?? "");
  if (text.length > 20_000) return fail("That list is too long");
  const items = parseTopicLines(text, await nextSyllabusNumber(courseId));
  const r = await run(() => addSyllabusItems(ctx, courseId, items));
  if ("error" in r) return fail(r.error);
  refreshCourse(courseId);
  return ok(`${items.length} topic${items.length === 1 ? "" : "s"} added`);
}

export async function updateSyllabusItemAction(
  courseId: string,
  itemId: string,
  form: FormData,
): Promise<ActionResult> {
  const ctx = await requireAdmin();
  if (!uuid.safeParse(itemId).success || !(await courseOr404(courseId))) return fail("Not found");
  const parsed = syllabusItemSchema.safeParse(Object.fromEntries(form));
  if (!parsed.success) return fail("Check the details", zodFieldErrors(parsed.error.issues));
  const r = await run(() => updateSyllabusItem(ctx, courseId, itemId, parsed.data));
  if ("error" in r) return fail(r.error);
  refreshCourse(courseId);
  return ok("Topic saved");
}

export async function archiveSyllabusItemAction(
  courseId: string,
  itemId: string,
): Promise<ActionResult> {
  const ctx = await requireAdmin();
  if (!uuid.safeParse(itemId).success || !(await courseOr404(courseId))) return fail("Not found");
  const r = await run(() => archiveSyllabusItem(ctx, courseId, itemId));
  if ("error" in r) return fail(r.error);
  refreshCourse(courseId);
  return ok("Topic removed");
}

export async function archiveSyllabusMaterialAction(
  courseId: string,
  fileId: string,
): Promise<ActionResult> {
  const ctx = await requireAdmin();
  if (!uuid.safeParse(fileId).success || !(await courseOr404(courseId))) return fail("Not found");
  const r = await run(() => archiveSyllabusMaterial(ctx, courseId, fileId));
  if ("error" in r) return fail(r.error);
  refreshCourse(courseId);
  return ok("File removed");
}

/** Refresh the syllabus page after an upload finishes (the upload itself is audited). */
export async function syllabusUploadedAction(courseId: string): Promise<ActionResult> {
  await requireAdmin();
  if (!(await courseOr404(courseId))) return fail("Course not found");
  refreshCourse(courseId);
  return ok("Uploaded");
}

// ---------------------------------------------------------------------------
// Batches and sessions
// ---------------------------------------------------------------------------

export async function createBatchAction(courseId: string, form: FormData): Promise<IdResult> {
  const ctx = await requireAdmin();
  const course = await courseOr404(courseId);
  if (!course) return fail("Course not found");
  const parsed = parseBatchForm(form, course.grouping);
  if (!parsed.success) return fail("Check the details", zodFieldErrors(parsed.error.issues));
  const r = await run(() => createBatch(ctx, course, parsed.data));
  if ("error" in r) return fail(r.error);
  refreshCourse(courseId);
  return { ...ok(`${parsed.data.code} created`), id: r.value.id };
}

export async function updateBatchAction(
  courseId: string,
  batchId: string,
  form: FormData,
): Promise<ActionResult> {
  const ctx = await requireAdmin();
  const course = await courseOr404(courseId);
  if (!course || !uuid.safeParse(batchId).success) return fail("Not found");
  const parsed = parseBatchForm(form, course.grouping);
  if (!parsed.success) return fail("Check the details", zodFieldErrors(parsed.error.issues));
  const r = await run(() => updateBatch(ctx, course, batchId, parsed.data));
  if ("error" in r) return fail(r.error);
  refreshCourse(courseId);
  return ok(`${parsed.data.code} saved`);
}

export async function closeBatchAction(courseId: string, batchId: string): Promise<ActionResult> {
  const ctx = await requireAdmin();
  if (!uuid.safeParse(courseId).success || !uuid.safeParse(batchId).success)
    return fail("Not found");
  const r = await run(() => closeBatch(ctx, courseId, batchId));
  if ("error" in r) return fail(r.error);
  refreshCourse(courseId);
  return ok("Marked as completed");
}

export async function archiveBatchAction(courseId: string, batchId: string): Promise<ActionResult> {
  const ctx = await requireAdmin();
  if (!uuid.safeParse(courseId).success || !uuid.safeParse(batchId).success)
    return fail("Not found");
  const r = await run(() => archiveBatch(ctx, courseId, batchId));
  if ("error" in r) return fail(r.error);
  refreshCourse(courseId);
  return ok("Archived");
}
