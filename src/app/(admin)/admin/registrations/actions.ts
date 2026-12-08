"use server";

import { revalidatePath } from "next/cache";
import { z } from "zod";
import { fail, ok, zodFieldErrors, type ActionResult } from "@/lib/action-result";
import { requireAdmin } from "@/server/auth/guards";
import {
  approveRegistration,
  approveSchema,
  RegistrationError,
  rejectRegistration,
} from "@/server/services/registrations";

/** Approve or reject a registration (FR-12.2). Admin only (NFR-1.3). */

const uuid = z.uuid();

export async function approveRegistrationAction(
  id: string,
  form: FormData,
): Promise<ActionResult & { studentId?: string }> {
  const ctx = await requireAdmin();
  if (!uuid.safeParse(id).success) return fail("Registration not found");
  const parsed = approveSchema.safeParse(Object.fromEntries(form));
  if (!parsed.success) return fail("Check the details", zodFieldErrors(parsed.error.issues));
  try {
    const r = await approveRegistration(ctx, id, parsed.data);
    revalidatePath("/admin/registrations");
    revalidatePath("/admin");
    return {
      ...ok(
        r.isNewAccount
          ? "Approved. Sign-in details emailed."
          : "Approved. Added to their existing account.",
      ),
      studentId: r.studentId,
    };
  } catch (e) {
    if (e instanceof RegistrationError) return fail(e.message);
    throw e;
  }
}

const rejectSchema = z.object({ reason: z.string().trim().min(3, "Give a reason").max(500) });

export async function rejectRegistrationAction(id: string, form: FormData): Promise<ActionResult> {
  const ctx = await requireAdmin();
  if (!uuid.safeParse(id).success) return fail("Registration not found");
  const parsed = rejectSchema.safeParse(Object.fromEntries(form));
  if (!parsed.success) return fail("Check the details", zodFieldErrors(parsed.error.issues));
  try {
    await rejectRegistration(ctx, id, parsed.data.reason);
  } catch (e) {
    if (e instanceof RegistrationError) return fail(e.message);
    throw e;
  }
  revalidatePath("/admin/registrations");
  revalidatePath("/admin");
  return ok("Rejected. The applicant was emailed the reason.");
}
