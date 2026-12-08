"use server";

import { revalidatePath } from "next/cache";
import { z } from "zod";
import { fail, ok, zodFieldErrors, type ActionResult } from "@/lib/action-result";
import { requireAdmin } from "@/server/auth/guards";
import {
  archiveClass,
  archiveClassFile,
  ClassError,
  clearClassDate,
  ensureClass,
  fillClassesFromSyllabus,
  scheduleClass,
  updateClassDetails,
} from "@/server/services/classes";
import { classDetailsSchema, classScheduleSchema } from "@/server/validation/classes";

/** Class calendar actions (FR-5.1 to FR-5.6). Every one checks the admin first (NFR-1.3). */

const uuid = z.uuid();

async function run<T>(fn: () => Promise<T>, message: (r: T) => string): Promise<ActionResult> {
  try {
    const r = await fn();
    revalidatePath("/admin", "layout");
    return ok(message(r));
  } catch (e) {
    if (e instanceof ClassError) return fail(e.message);
    throw e;
  }
}

const plural = (n: number, word: string) =>
  `${n} ${word}${n === 1 ? "" : /(s|ch)$/.test(word) ? "es" : "s"}`;

export async function fillFromSyllabusAction(batchId: string): Promise<ActionResult> {
  const ctx = await requireAdmin();
  if (!uuid.safeParse(batchId).success) return fail("Batch not found");
  return run(
    () => fillClassesFromSyllabus(ctx, batchId),
    (n) =>
      n ? `${plural(n, "class")} added from the syllabus` : "Every syllabus class is already here",
  );
}

/** FR-5.3: create the class for an empty slot before its first upload. */
export async function ensureClassAction(
  batchId: string,
  number: number,
): Promise<ActionResult & { classId?: string }> {
  const ctx = await requireAdmin();
  if (!uuid.safeParse(batchId).success) return fail("Batch not found");
  try {
    const classId = await ensureClass(ctx, batchId, number);
    return { ok: true, classId };
  } catch (e) {
    if (e instanceof ClassError) return fail(e.message);
    throw e;
  }
}

export async function classFilesChangedAction(): Promise<ActionResult> {
  await requireAdmin();
  revalidatePath("/admin", "layout");
  return ok();
}

export async function updateClassDetailsAction(
  classId: string,
  form: FormData,
): Promise<ActionResult> {
  const ctx = await requireAdmin();
  if (!uuid.safeParse(classId).success) return fail("Class not found");
  const parsed = classDetailsSchema.safeParse(Object.fromEntries(form));
  if (!parsed.success) return fail("Check the details", zodFieldErrors(parsed.error.issues));
  return run(
    () => updateClassDetails(ctx, classId, parsed.data),
    (others) => (others ? `Saved here and in ${plural(others, "other batch")}` : "Class saved"),
  );
}

/** FR-5.4: set or change the date; optionally tell the batch in the portal and by email. */
export async function scheduleClassAction(classId: string, form: FormData): Promise<ActionResult> {
  const ctx = await requireAdmin();
  if (!uuid.safeParse(classId).success) return fail("Class not found");
  const parsed = classScheduleSchema.safeParse(Object.fromEntries(form));
  if (!parsed.success) return fail("Check the date and time", zodFieldErrors(parsed.error.issues));
  return run(
    () => scheduleClass(ctx, classId, parsed.data),
    (told) =>
      parsed.data.notify
        ? `Date saved. ${plural(told, "student")} notified in the portal and by email.`
        : "Date saved",
  );
}

export async function clearClassDateAction(classId: string): Promise<ActionResult> {
  const ctx = await requireAdmin();
  if (!uuid.safeParse(classId).success) return fail("Class not found");
  return run(
    () => clearClassDate(ctx, classId),
    () => "Date cleared",
  );
}

export async function archiveClassAction(classId: string): Promise<ActionResult> {
  const ctx = await requireAdmin();
  if (!uuid.safeParse(classId).success) return fail("Class not found");
  return run(
    () => archiveClass(ctx, classId),
    () => "Class removed",
  );
}

export async function archiveClassFileAction(
  classId: string,
  fileId: string,
): Promise<ActionResult> {
  const ctx = await requireAdmin();
  if (!uuid.safeParse(classId).success || !uuid.safeParse(fileId).success)
    return fail("File not found");
  return run(
    () => archiveClassFile(ctx, classId, fileId),
    () => "File removed",
  );
}
