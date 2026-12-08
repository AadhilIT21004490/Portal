"use server";

import { revalidatePath } from "next/cache";
import { z } from "zod";
import { fail, ok, zodFieldErrors, type ActionResult } from "@/lib/action-result";
import { requireAdmin } from "@/server/auth/guards";
import {
  archiveExpense,
  archiveExpenseReceipt,
  createExpense,
  FinanceError,
  updateExpense,
} from "@/server/services/finance";
import { expenseEditSchema, expenseSchema } from "@/server/validation/finance";

/** Expense actions (FR-8.1). Every one checks the admin first (NFR-1.3). */

const uuid = z.uuid();

async function run<T>(fn: () => Promise<T>, message: string): Promise<ActionResult> {
  try {
    await fn();
    revalidatePath("/admin", "layout");
    return ok(message);
  } catch (e) {
    if (e instanceof FinanceError) return fail(e.message);
    throw e;
  }
}

export async function createExpenseAction(
  form: FormData,
): Promise<ActionResult & { expenseId?: string }> {
  const ctx = await requireAdmin();
  const parsed = expenseSchema.safeParse(Object.fromEntries(form));
  if (!parsed.success) return fail("Check the expense", zodFieldErrors(parsed.error.issues));
  try {
    const e = await createExpense(ctx, parsed.data);
    revalidatePath("/admin", "layout");
    return { ok: true, message: "Expense saved", expenseId: e.id };
  } catch (e) {
    if (e instanceof FinanceError) return fail(e.message);
    throw e;
  }
}

export async function updateExpenseAction(id: string, form: FormData): Promise<ActionResult> {
  const ctx = await requireAdmin();
  if (!uuid.safeParse(id).success) return fail("Expense not found");
  const parsed = expenseEditSchema.safeParse(Object.fromEntries(form));
  if (!parsed.success) return fail("Check the expense", zodFieldErrors(parsed.error.issues));
  return run(() => updateExpense(ctx, id, parsed.data), "Expense saved");
}

export async function archiveExpenseAction(id: string): Promise<ActionResult> {
  const ctx = await requireAdmin();
  if (!uuid.safeParse(id).success) return fail("Expense not found");
  return run(() => archiveExpense(ctx, id), "Expense removed");
}

export async function archiveExpenseReceiptAction(
  id: string,
  fileId: string,
): Promise<ActionResult> {
  const ctx = await requireAdmin();
  if (!uuid.safeParse(id).success || !uuid.safeParse(fileId).success) return fail("File not found");
  return run(() => archiveExpenseReceipt(ctx, id, fileId), "Receipt removed");
}

export async function expenseFilesChangedAction(): Promise<ActionResult> {
  await requireAdmin();
  revalidatePath("/admin", "layout");
  return ok();
}
