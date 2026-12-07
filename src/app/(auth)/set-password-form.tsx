"use client";

import Link from "next/link";
import { useActionState } from "react";
import { Field } from "@/components/ui/field";
import { FormMessage } from "@/components/ui/form-message";
import { SubmitButton } from "@/components/ui/submit-button";
import { setPasswordAction } from "./actions";

export function SetPasswordForm({
  token,
  purpose,
  email,
}: {
  token: string;
  purpose: "password_reset" | "set_password";
  email: string;
}) {
  const [state, action] = useActionState(setPasswordAction, null);
  const errors = state && !state.ok ? state.fieldErrors : undefined;
  return (
    <form action={action} className="grid gap-4" noValidate>
      <div>
        <h1 className="text-xl font-semibold text-primary">
          {purpose === "set_password" ? "Set your password" : "Choose a new password"}
        </h1>
        <p className="mt-1 text-sm text-muted">For {email}</p>
      </div>
      {state && !state.ok && !errors && <FormMessage tone="error">{state.error}</FormMessage>}
      <input type="hidden" name="token" value={token} />
      <input type="hidden" name="purpose" value={purpose} />
      {/* Lets password managers save the password against the right account. */}
      <input type="email" name="username" value={email} autoComplete="username" readOnly hidden />
      <Field
        label="New password"
        name="password"
        type="password"
        autoComplete="new-password"
        required
        minLength={8}
        hint="At least 8 characters"
        error={errors?.password}
      />
      <Field
        label="Confirm password"
        name="confirm"
        type="password"
        autoComplete="new-password"
        required
        error={errors?.confirm}
      />
      <SubmitButton className="w-full">Save password</SubmitButton>
      <Link href="/login" className="text-center text-sm text-primary hover:underline">
        Back to sign in
      </Link>
    </form>
  );
}

export function ExpiredLink() {
  return (
    <div className="grid gap-4 text-center">
      <h1 className="text-xl font-semibold text-primary">Link expired</h1>
      <p className="text-sm text-muted">
        This link has expired or was already used. You can ask for a new one.
      </p>
      <Link href="/forgot-password" className="text-sm font-medium text-primary hover:underline">
        Send me a new link
      </Link>
    </div>
  );
}
