"use server";

import { revalidatePath } from "next/cache";
import { z } from "zod";
import { fail, ok, zodFieldErrors, type ActionResult } from "@/lib/action-result";
import { requireStudent } from "@/server/auth/guards";
import { PaymentError, submitStudentPayment } from "@/server/services/payments";
import { StudentError, updateMyContact } from "@/server/services/students";
import { studentIdForUser } from "@/server/services/portal";
import { PrivacyError, requestErasure } from "@/server/services/privacy";
import { myContactSchema } from "@/server/validation/portal";
import { studentPaymentSchema } from "@/server/validation/payments";
import { AssessmentError, submitAssessment } from "@/server/services/assessments";
import { studentSubmissionSchema } from "@/server/validation/mocks";

/**
 * Student portal actions. Each checks the student first (NFR-1.3); the
 * services then act only on the signed-in student's own records, so another
 * student's enrolment id behaves like a missing one.
 */

/** FR-15.4: Pay & upload. Pending until ACL confirms. */
export async function submitPaymentAction(
  enrolmentId: string,
  form: FormData,
): Promise<ActionResult> {
  const ctx = await requireStudent();
  if (!z.uuid().safeParse(enrolmentId).success) return fail("Enrolment not found");
  const parsed = studentPaymentSchema.safeParse(Object.fromEntries(form));
  if (!parsed.success)
    return fail("Check the highlighted fields", zodFieldErrors(parsed.error.issues));
  try {
    await submitStudentPayment(ctx, enrolmentId, parsed.data);
  } catch (e) {
    if (e instanceof PaymentError) return fail(e.message);
    throw e;
  }
  revalidatePath("/portal", "layout");
  revalidatePath("/admin", "layout");
  return ok("Sent. ACL will check it and let you know.");
}

/** FR-15.10: phone and location. */
export async function updateMyContactAction(form: FormData): Promise<ActionResult> {
  const ctx = await requireStudent();
  const parsed = myContactSchema.safeParse(Object.fromEntries(form));
  if (!parsed.success)
    return fail("Check the highlighted fields", zodFieldErrors(parsed.error.issues));
  try {
    await updateMyContact(ctx, parsed.data);
  } catch (e) {
    if (e instanceof StudentError) return fail(e.message);
    throw e;
  }
  revalidatePath("/portal", "layout");
  return ok("Your details are saved");
}

/** FR-15.9: submit work for a module assessment as a new version. */
export async function submitAssessmentAction(
  assessmentId: string,
  form: FormData,
): Promise<ActionResult> {
  const ctx = await requireStudent();
  if (!z.uuid().safeParse(assessmentId).success) return fail("Assessment not found");
  const parsed = studentSubmissionSchema.safeParse(Object.fromEntries(form));
  if (!parsed.success)
    return fail("Check the highlighted fields", zodFieldErrors(parsed.error.issues));
  let r: { version: number; late: boolean };
  try {
    r = await submitAssessment(ctx, assessmentId, parsed.data);
  } catch (e) {
    if (e instanceof AssessmentError) return fail(e.message);
    throw e;
  }
  revalidatePath("/portal", "layout");
  revalidatePath("/admin", "layout");
  return ok(
    `${r.version > 1 ? `Version ${r.version} submitted` : "Submitted"}${r.late ? " (after the due date)" : ""}. ACL will mark it and let you know.`,
  );
}

/** NFR-1.7: ask ACL to delete my personal data. Admins are notified and act on it. */
export async function requestErasureAction(): Promise<ActionResult> {
  const ctx = await requireStudent();
  const studentId = await studentIdForUser(ctx.user.id);
  if (!studentId) return fail("Not found");
  try {
    await requestErasure(ctx, studentId);
  } catch (e) {
    if (e instanceof PrivacyError) return fail(e.message);
    throw e;
  }
  return ok("Request sent. ACL will contact you to confirm before deleting anything.");
}
