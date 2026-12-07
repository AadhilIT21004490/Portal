"use server";

import { redirect } from "next/navigation";
import { z } from "zod";
import { fail, zodFieldErrors, type ActionResult } from "@/lib/action-result";
import { signOut } from "@/server/auth";
import { requireAdmin, requireUser } from "@/server/auth/guards";
import { passwordSchema } from "@/server/auth/password-policy";
import { AccountError, changePassword, confirmTwoFactor } from "@/server/services/account";

const changeSchema = z
  .object({
    current: z.string().min(1, "Enter your current password"),
    password: passwordSchema,
    confirm: z.string(),
  })
  .refine((v) => v.password === v.confirm, {
    message: "Passwords do not match",
    path: ["confirm"],
  });

export async function changePasswordAction(
  _prev: ActionResult | null,
  form: FormData,
): Promise<ActionResult> {
  const ctx = await requireUser();
  const parsed = changeSchema.safeParse(Object.fromEntries(form));
  if (!parsed.success)
    return fail("Check the highlighted fields", zodFieldErrors(parsed.error.issues));
  try {
    await changePassword(ctx, parsed.data.current, parsed.data.password);
  } catch (e) {
    if (e instanceof AccountError) return fail(e.message, { current: e.message });
    throw e;
  }
  await signOut({ redirectTo: "/login?done=changed" });
  return { ok: true };
}

export async function confirmTwoFactorAction(
  _prev: ActionResult | null,
  form: FormData,
): Promise<ActionResult> {
  const ctx = await requireAdmin({ allowWithout2fa: true });
  try {
    await confirmTwoFactor(ctx, String(form.get("code") ?? ""));
  } catch (e) {
    if (e instanceof AccountError) return fail(e.message, { code: e.message });
    throw e;
  }
  redirect("/admin");
}
