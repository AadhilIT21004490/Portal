"use server";

import { revalidatePath } from "next/cache";
import { z } from "zod";
import { fail, ok, zodFieldErrors, type ActionResult } from "@/lib/action-result";
import { requireAdmin } from "@/server/auth/guards";
import {
  adminInputSchema,
  AdminUserError,
  createAdmin,
  resendInvite,
  resetAdminTwoFactor,
  setAdminActive,
  unlockAdmin,
  updateAdmin,
} from "@/server/services/admin-users";

const idSchema = z.uuid();

async function run(fn: () => Promise<unknown>, message: string): Promise<ActionResult> {
  try {
    await fn();
  } catch (e) {
    if (e instanceof AdminUserError) return fail(e.message);
    throw e;
  }
  revalidatePath("/admin/users");
  return ok(message);
}

export async function createAdminAction(form: FormData): Promise<ActionResult> {
  const ctx = await requireAdmin();
  const parsed = adminInputSchema.safeParse(Object.fromEntries(form));
  if (!parsed.success) return fail("Check the details", zodFieldErrors(parsed.error.issues));
  return run(() => createAdmin(ctx, parsed.data), `Invitation sent to ${parsed.data.email}`);
}

export async function updateAdminAction(id: string, form: FormData): Promise<ActionResult> {
  const ctx = await requireAdmin();
  const parsed = adminInputSchema.safeParse(Object.fromEntries(form));
  if (!parsed.success || !idSchema.safeParse(id).success) return fail("Check the details");
  return run(() => updateAdmin(ctx, id, parsed.data), "Admin updated");
}

export async function setAdminActiveAction(id: string, active: boolean): Promise<ActionResult> {
  const ctx = await requireAdmin();
  if (!idSchema.safeParse(id).success) return fail("Admin not found");
  return run(
    () => setAdminActive(ctx, id, active),
    active ? "Admin reactivated" : "Admin deactivated",
  );
}

export async function resetTwoFactorAction(id: string): Promise<ActionResult> {
  const ctx = await requireAdmin();
  if (!idSchema.safeParse(id).success) return fail("Admin not found");
  return run(
    () => resetAdminTwoFactor(ctx, id),
    "Two-factor reset. They will set it up at next sign-in.",
  );
}

export async function unlockAdminAction(id: string): Promise<ActionResult> {
  const ctx = await requireAdmin();
  if (!idSchema.safeParse(id).success) return fail("Admin not found");
  return run(() => unlockAdmin(ctx, id), "Account unlocked");
}

export async function resendInviteAction(id: string): Promise<ActionResult> {
  const ctx = await requireAdmin();
  if (!idSchema.safeParse(id).success) return fail("Admin not found");
  return run(() => resendInvite(ctx, id), "Invitation sent again");
}
