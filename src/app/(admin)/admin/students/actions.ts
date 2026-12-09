"use server";

import { revalidatePath } from "next/cache";
import { z } from "zod";
import { fail, ok, zodFieldErrors, type ActionResult } from "@/lib/action-result";
import { parseMoneyInput, toCents } from "@/lib/money";
import { requireAdmin } from "@/server/auth/guards";
import { getBatch } from "@/server/services/batches";
import { eraseStudentData, PrivacyError } from "@/server/services/privacy";
import { enrolStudent, EnrolError, resendStudentAccess } from "@/server/services/enrolments";
import {
  moveEnrolment,
  sendBalanceReminders,
  setStudentActive,
  StudentError,
  studentDetailsSchema,
  updateStudentDetails,
} from "@/server/services/students";

/** Students (FR-4.1, FR-4.2, FR-4.7). Every action checks the admin first (NFR-1.3). */

const uuid = z.uuid();

async function run(fn: () => Promise<unknown>, message: string): Promise<ActionResult> {
  try {
    await fn();
  } catch (e) {
    if (e instanceof StudentError || e instanceof EnrolError) return fail(e.message);
    throw e;
  }
  revalidatePath("/admin/students", "layout");
  revalidatePath("/admin/courses", "layout");
  return ok(message);
}

const money = (label: string) =>
  z.string().transform((v, ctx) => {
    const p = parseMoneyInput(v === "" ? "0" : v);
    if (p === null) {
      ctx.addIssue({ code: "custom", message: `Enter the ${label} as an amount` });
      return z.NEVER;
    }
    return p;
  });

const termsSchema = z
  .object({
    plan: z.coerce.number().int().min(1).max(3),
    mockPackage: z.preprocess(
      (v) => (v === "" || v === undefined ? undefined : v),
      z.coerce.number().int().min(1).max(3).optional(),
    ),
    fee: money("course fee"),
    discountAmount: money("discount"),
    discountNote: z.preprocess(
      (v) => (typeof v === "string" && v.trim() === "" ? undefined : v),
      z.string().trim().max(200).optional(),
    ),
  })
  .refine((t) => toCents(t.discountAmount) <= toCents(t.fee), {
    path: ["discountAmount"],
    message: "The discount is more than the fee",
  });

/** Add a student straight to a batch, without a registration (FR-4.2). */
export async function addStudentAction(
  courseId: string,
  batchId: string,
  form: FormData,
): Promise<ActionResult> {
  const ctx = await requireAdmin();
  if (!uuid.safeParse(courseId).success || !uuid.safeParse(batchId).success)
    return fail("Not found");
  const batch = await getBatch(courseId, batchId);
  if (!batch) return fail("Batch not found");
  const raw = Object.fromEntries(form);
  const details = studentDetailsSchema.safeParse(raw);
  const terms = termsSchema.safeParse(raw);
  if (!details.success || !terms.success)
    return fail(
      "Check the details",
      zodFieldErrors([...(details.error?.issues ?? []), ...(terms.error?.issues ?? [])]),
    );
  const isMock = batch.course.type === "mock_interview";
  if (isMock && !terms.data.mockPackage) return fail("Choose the mock package");
  return run(
    () =>
      enrolStudent(ctx, {
        batch,
        details: details.data,
        terms: {
          fee: terms.data.fee,
          discountAmount: terms.data.discountAmount,
          discountNote: terms.data.discountNote ?? null,
          plan: isMock ? 1 : terms.data.plan,
          mockPackage: isMock ? (terms.data.mockPackage ?? null) : null,
        },
      }),
    `${details.data.fullName} added. Sign-in details emailed.`,
  );
}

export async function updateStudentAction(id: string, form: FormData): Promise<ActionResult> {
  const ctx = await requireAdmin();
  if (!uuid.safeParse(id).success) return fail("Student not found");
  const parsed = studentDetailsSchema.safeParse(Object.fromEntries(form));
  if (!parsed.success) return fail("Check the details", zodFieldErrors(parsed.error.issues));
  return run(() => updateStudentDetails(ctx, id, parsed.data), "Details saved");
}

export async function setStudentActiveAction(id: string, active: boolean): Promise<ActionResult> {
  const ctx = await requireAdmin();
  if (!uuid.safeParse(id).success) return fail("Student not found");
  return run(
    () => setStudentActive(ctx, id, active),
    active ? "Student reactivated" : "Student deactivated and signed out",
  );
}

export async function moveEnrolmentAction(
  enrolmentId: string,
  form: FormData,
): Promise<ActionResult> {
  const ctx = await requireAdmin();
  const to = String(form.get("batchId") ?? "");
  if (!uuid.safeParse(enrolmentId).success || !uuid.safeParse(to).success)
    return fail("Choose a batch");
  let moved = { from: "", to: "" };
  const r = await run(async () => {
    moved = await moveEnrolment(ctx, enrolmentId, to);
  }, "Moved");
  return r.ok ? ok(`Moved from ${moved.from} to ${moved.to}`) : r;
}

export async function resendAccessAction(studentId: string): Promise<ActionResult> {
  await requireAdmin();
  if (!uuid.safeParse(studentId).success) return fail("Student not found");
  return run(() => resendStudentAccess(studentId), "Sign-in email sent again");
}

export async function sendBalanceRemindersAction(batchId: string): Promise<ActionResult> {
  await requireAdmin();
  if (!uuid.safeParse(batchId).success) return fail("Batch not found");
  let count = 0;
  const r = await run(async () => {
    count = await sendBalanceReminders(batchId);
  }, "Sent");
  if (!r.ok) return r;
  return ok(
    count
      ? `Reminder emailed to ${count} student${count === 1 ? "" : "s"}`
      : "Nobody in this batch has a balance to pay",
  );
}

/** NFR-1.7: erase a student's personal data on their request. Money records stay. */
export async function eraseStudentDataAction(
  studentId: string,
  confirm: string,
): Promise<ActionResult> {
  const ctx = await requireAdmin();
  if (!z.uuid().safeParse(studentId).success) return fail("Student not found");
  if (typeof confirm !== "string" || confirm.length > 20) return fail("Type ERASE to confirm");
  try {
    await eraseStudentData(ctx, studentId, confirm);
  } catch (e) {
    if (e instanceof PrivacyError) return fail(e.message);
    throw e;
  }
  revalidatePath("/admin", "layout");
  return ok("Personal data erased");
}
