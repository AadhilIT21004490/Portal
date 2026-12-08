"use server";

import { revalidatePath } from "next/cache";
import { z } from "zod";
import { fail, ok, zodFieldErrors, type ActionResult } from "@/lib/action-result";
import { requireAdmin } from "@/server/auth/guards";
import {
  addReceivedWork,
  archiveAssessmentFile,
  archiveSubmissionFile,
  AssessmentError,
  markSubmission,
  updateAssessment,
} from "@/server/services/assessments";
import { assessmentSchema, markSchema, receivedWorkSchema } from "@/server/validation/mocks";

/** Assessment actions (FR-11.1 to FR-11.3). Every one checks the admin first (NFR-1.3). */

const uuid = z.uuid();

async function run<T>(fn: () => Promise<T>, message: (r: T) => string): Promise<ActionResult> {
  try {
    const r = await fn();
    revalidatePath("/admin", "layout");
    return ok(message(r));
  } catch (e) {
    if (e instanceof AssessmentError) return fail(e.message);
    throw e;
  }
}

export async function updateAssessmentAction(id: string, form: FormData): Promise<ActionResult> {
  const ctx = await requireAdmin();
  if (!uuid.safeParse(id).success) return fail("Assessment not found");
  const parsed = assessmentSchema.safeParse(Object.fromEntries(form));
  if (!parsed.success)
    return fail("Check the assessment details", zodFieldErrors(parsed.error.issues));
  return run(
    () => updateAssessment(ctx, id, parsed.data),
    () => "Assessment saved",
  );
}

export async function archiveAssessmentFileAction(
  id: string,
  fileId: string,
): Promise<ActionResult> {
  const ctx = await requireAdmin();
  if (!uuid.safeParse(id).success || !uuid.safeParse(fileId).success) return fail("File not found");
  return run(
    () => archiveAssessmentFile(ctx, id, fileId),
    () => "File removed",
  );
}

/** FR-11.3: a new version for work received by email or WhatsApp; its files upload next. */
export async function addReceivedWorkAction(
  assessmentId: string,
  enrolmentId: string,
  note: string,
): Promise<ActionResult & { submissionId?: string }> {
  const ctx = await requireAdmin();
  if (!uuid.safeParse(assessmentId).success || !uuid.safeParse(enrolmentId).success)
    return fail("Assessment not found");
  const parsed = receivedWorkSchema.safeParse({ note });
  if (!parsed.success) return fail("The note is too long");
  try {
    const submissionId = await addReceivedWork(
      ctx,
      assessmentId,
      enrolmentId,
      parsed.data.note ?? null,
    );
    return { ok: true, submissionId };
  } catch (e) {
    if (e instanceof AssessmentError) return fail(e.message);
    throw e;
  }
}

export async function markSubmissionAction(
  submissionId: string,
  form: FormData,
): Promise<ActionResult> {
  const ctx = await requireAdmin();
  if (!uuid.safeParse(submissionId).success) return fail("Submission not found");
  const parsed = markSchema.safeParse(Object.fromEntries(form));
  if (!parsed.success) return fail("Check the mark", zodFieldErrors(parsed.error.issues));
  return run(
    () => markSubmission(ctx, submissionId, parsed.data),
    (r) => (r.told ? "Marked. The student was told in the portal and by email." : "Mark saved"),
  );
}

export async function archiveSubmissionFileAction(
  submissionId: string,
  fileId: string,
): Promise<ActionResult> {
  const ctx = await requireAdmin();
  if (!uuid.safeParse(submissionId).success || !uuid.safeParse(fileId).success)
    return fail("File not found");
  return run(
    () => archiveSubmissionFile(ctx, submissionId, fileId),
    () => "File removed",
  );
}

export async function assessmentFilesChangedAction(): Promise<ActionResult> {
  await requireAdmin();
  revalidatePath("/admin", "layout");
  return ok();
}
