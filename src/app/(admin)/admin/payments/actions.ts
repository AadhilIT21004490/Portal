"use server";

import { revalidatePath } from "next/cache";
import { z } from "zod";
import { fail, ok, zodFieldErrors, type ActionResult } from "@/lib/action-result";
import { requireAdmin } from "@/server/auth/guards";
import {
  archivePayment,
  confirmPayment,
  overridePaymentRate,
  PaymentError,
  recordPayment,
  recordRefund,
  rejectPayment,
  updateDueDates,
  updateFeePlan,
  updatePaymentDetails,
} from "@/server/services/payments";
import {
  archivePaymentSchema,
  confirmFormSchema,
  dueDatesSchema,
  feePlanSchema,
  paymentDetailsSchema,
  paymentFormSchema,
  rateOverrideSchema,
  refundFormSchema,
  rejectFormSchema,
} from "@/server/validation/payments";

/** Payment actions (FR-4.5, FR-7.x, NFR-5.2). Every one checks the admin first (NFR-1.3). */

const uuid = z.uuid();

async function run(fn: () => Promise<unknown>, message: string): Promise<ActionResult> {
  try {
    await fn();
  } catch (e) {
    if (e instanceof PaymentError) return fail(e.message);
    if (e instanceof Error && e.message.includes("locked (NFR-5.2)"))
      return fail("That payment's rate is locked. Use Override rate.");
    throw e;
  }
  revalidatePath("/admin", "layout");
  return ok(message);
}

export type RecordResult = ActionResult & { paymentId?: string };

/** FR-7.2, FR-7.3: record a payment; confirmed with its rate locked. Returns the id for receipt uploads. */
export async function recordPaymentAction(
  enrolmentId: string,
  form: FormData,
): Promise<RecordResult> {
  const ctx = await requireAdmin();
  if (!uuid.safeParse(enrolmentId).success) return fail("Enrolment not found");
  const parsed = paymentFormSchema.safeParse(Object.fromEntries(form));
  if (!parsed.success) return fail("Check the details", zodFieldErrors(parsed.error.issues));
  let paymentId: string | undefined;
  const r = await run(async () => {
    paymentId = (await recordPayment(ctx, enrolmentId, parsed.data)).id;
  }, "Payment recorded and confirmed");
  return { ...r, paymentId };
}

export async function confirmPaymentAction(id: string, form: FormData): Promise<ActionResult> {
  const ctx = await requireAdmin();
  if (!uuid.safeParse(id).success) return fail("Payment not found");
  const parsed = confirmFormSchema.safeParse(Object.fromEntries(form));
  if (!parsed.success) return fail("Check the details", zodFieldErrors(parsed.error.issues));
  return run(() => confirmPayment(ctx, id, parsed.data), "Confirmed. The student has been told.");
}

export async function rejectPaymentAction(id: string, form: FormData): Promise<ActionResult> {
  const ctx = await requireAdmin();
  if (!uuid.safeParse(id).success) return fail("Payment not found");
  const parsed = rejectFormSchema.safeParse(Object.fromEntries(form));
  if (!parsed.success) return fail("Check the details", zodFieldErrors(parsed.error.issues));
  return run(
    () => rejectPayment(ctx, id, parsed.data.note),
    "Rejected. The student has been told why.",
  );
}

export async function updatePaymentDetailsAction(
  id: string,
  form: FormData,
): Promise<ActionResult> {
  const ctx = await requireAdmin();
  if (!uuid.safeParse(id).success) return fail("Payment not found");
  const parsed = paymentDetailsSchema.safeParse(Object.fromEntries(form));
  if (!parsed.success) return fail("Check the details", zodFieldErrors(parsed.error.issues));
  return run(() => updatePaymentDetails(ctx, id, parsed.data), "Payment details saved");
}

/** NFR-5.2: the logged override of a locked rate. */
export async function overrideRateAction(id: string, form: FormData): Promise<ActionResult> {
  const ctx = await requireAdmin();
  if (!uuid.safeParse(id).success) return fail("Payment not found");
  const parsed = rateOverrideSchema.safeParse(Object.fromEntries(form));
  if (!parsed.success) return fail("Check the details", zodFieldErrors(parsed.error.issues));
  return run(() => overridePaymentRate(ctx, id, parsed.data), "Rate changed and logged");
}

export async function archivePaymentAction(id: string, form: FormData): Promise<ActionResult> {
  const ctx = await requireAdmin();
  if (!uuid.safeParse(id).success) return fail("Payment not found");
  const parsed = archivePaymentSchema.safeParse(Object.fromEntries(form));
  if (!parsed.success) return fail("Check the details", zodFieldErrors(parsed.error.issues));
  return run(() => archivePayment(ctx, id, parsed.data.reason), "Payment archived");
}

/** FR-4.5: a refund, deducted from the paid total. */
export async function recordRefundAction(
  enrolmentId: string,
  form: FormData,
): Promise<ActionResult> {
  const ctx = await requireAdmin();
  if (!uuid.safeParse(enrolmentId).success) return fail("Enrolment not found");
  const parsed = refundFormSchema.safeParse(Object.fromEntries(form));
  if (!parsed.success) return fail("Check the details", zodFieldErrors(parsed.error.issues));
  return run(
    () => recordRefund(ctx, enrolmentId, parsed.data),
    parsed.data.withdraw ? "Refund recorded; the student is withdrawn" : "Refund recorded",
  );
}

export async function updateFeePlanAction(
  enrolmentId: string,
  form: FormData,
): Promise<ActionResult> {
  const ctx = await requireAdmin();
  if (!uuid.safeParse(enrolmentId).success) return fail("Enrolment not found");
  const parsed = feePlanSchema.safeParse(Object.fromEntries(form));
  if (!parsed.success) return fail("Check the details", zodFieldErrors(parsed.error.issues));
  return run(
    () => updateFeePlan(ctx, enrolmentId, parsed.data),
    "Fee and plan saved; instalments updated",
  );
}

export async function updateDueDatesAction(
  enrolmentId: string,
  form: FormData,
): Promise<ActionResult> {
  const ctx = await requireAdmin();
  if (!uuid.safeParse(enrolmentId).success) return fail("Enrolment not found");
  const parsed = dueDatesSchema.safeParse(Object.fromEntries(form));
  if (!parsed.success) return fail("Check the details", zodFieldErrors(parsed.error.issues));
  const d = parsed.data;
  return run(() => updateDueDates(ctx, enrolmentId, [d.due1, d.due2, d.due3]), "Due dates saved");
}
