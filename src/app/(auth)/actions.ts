"use server";

import { headers } from "next/headers";
import { redirect } from "next/navigation";
import { CredentialsSignin } from "next-auth";
import { z } from "zod";
import { fail, ok, zodFieldErrors, type ActionResult } from "@/lib/action-result";
import { signIn } from "@/server/auth";
import { newPasswordSchema } from "@/server/auth/password-policy";
import { ipFromHeaders } from "@/server/auth/request-ip";
import type { SignInErrorCode } from "@/server/auth/sign-in";
import {
  AccountError,
  requestPasswordReset,
  setPasswordWithToken,
} from "@/server/services/account";

export type LoginState = { step: "password" | "code"; error?: string };

const MESSAGES: Record<SignInErrorCode, string> = {
  invalid: "Email or password is not correct.",
  locked:
    "Too many failed attempts. Your account is locked for 15 minutes, or ask an admin to unlock it.",
  totp_required: "",
  bad_code: "That code is not right. Enter the current 6-digit code from your authenticator app.",
  rate_limited: "Too many sign-in attempts from this network. Wait 15 minutes and try again.",
};

/** Only same-site paths, so the login page cannot be used as an open redirect. */
function safePath(value: FormDataEntryValue | null): string {
  const s = typeof value === "string" ? value : "";
  return s.startsWith("/") && !s.startsWith("//") && !s.startsWith("/\\") ? s : "/";
}

export async function loginAction(_prev: LoginState, form: FormData): Promise<LoginState> {
  const email = String(form.get("email") ?? "");
  const password = String(form.get("password") ?? "");
  const code = String(form.get("code") ?? "");
  try {
    await signIn("credentials", { email, password, code, redirect: false });
  } catch (e) {
    if (e instanceof CredentialsSignin) {
      const c = (e.code as SignInErrorCode) ?? "invalid";
      if (c === "totp_required") return { step: "code" };
      if (c === "bad_code") return { step: "code", error: MESSAGES.bad_code };
      return { step: "password", error: MESSAGES[c] ?? MESSAGES.invalid };
    }
    throw e;
  }
  redirect(safePath(form.get("next")));
}

export async function forgotPasswordAction(
  _prev: ActionResult | null,
  form: FormData,
): Promise<ActionResult> {
  const parsed = z.email().safeParse(String(form.get("email") ?? "").trim());
  if (!parsed.success)
    return fail("Enter a valid email address", { email: "Enter a valid email address" });
  await requestPasswordReset(parsed.data, ipFromHeaders(await headers()));
  return ok(
    "If that email belongs to a student account, a reset link is on its way. Check your inbox and spam folder. The link works for 1 hour.",
  );
}

export async function setPasswordAction(
  _prev: ActionResult | null,
  form: FormData,
): Promise<ActionResult> {
  const purpose = form.get("purpose") === "set_password" ? "set_password" : "password_reset";
  const token = String(form.get("token") ?? "");
  const parsed = newPasswordSchema.safeParse({
    password: form.get("password"),
    confirm: form.get("confirm"),
  });
  if (!parsed.success)
    return fail("Check the highlighted fields", zodFieldErrors(parsed.error.issues));
  try {
    await setPasswordWithToken(
      token,
      purpose,
      parsed.data.password,
      ipFromHeaders(await headers()),
    );
  } catch (e) {
    if (e instanceof AccountError) return fail(e.message);
    throw e;
  }
  redirect(`/login?done=${purpose === "set_password" ? "set" : "reset"}`);
}
