"use client";

import { useActionState } from "react";
import { Field } from "@/components/ui/field";
import { SubmitButton } from "@/components/ui/submit-button";
import { confirmTwoFactorAction } from "../actions";

export function ConfirmTwoFactorForm() {
  const [state, action] = useActionState(confirmTwoFactorAction, null);
  return (
    <form action={action} className="grid gap-4" noValidate>
      <Field
        label="6-digit code from the app"
        name="code"
        inputMode="numeric"
        autoComplete="one-time-code"
        maxLength={6}
        required
        className="max-w-40 text-center text-lg tracking-[0.3em]"
        error={state && !state.ok ? state.error : undefined}
      />
      <SubmitButton className="justify-self-start">Turn on two-factor sign-in</SubmitButton>
    </form>
  );
}
