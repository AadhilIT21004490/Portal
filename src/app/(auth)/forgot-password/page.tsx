"use client";

import Link from "next/link";
import { useActionState } from "react";
import { Field } from "@/components/ui/field";
import { FormMessage } from "@/components/ui/form-message";
import { SubmitButton } from "@/components/ui/submit-button";
import { forgotPasswordAction } from "../actions";

export default function ForgotPasswordPage() {
  const [state, action] = useActionState(forgotPasswordAction, null);
  return (
    <form action={action} className="grid gap-4" noValidate>
      <div>
        <h1 className="text-xl font-semibold text-primary">Reset your password</h1>
        <p className="mt-1 text-sm text-muted">
          For students. Enter the email you registered with and we will send you a link to set a new
          password.
        </p>
      </div>
      {state?.ok && <FormMessage tone="success">{state.message}</FormMessage>}
      {state && !state.ok && <FormMessage tone="error">{state.error}</FormMessage>}
      {!state?.ok && (
        <>
          <Field label="Email" name="email" type="email" autoComplete="email" required />
          <SubmitButton className="w-full">Send reset link</SubmitButton>
        </>
      )}
      <p className="text-center text-xs text-muted">
        Admin passwords cannot be reset here. Contact whoever manages the portal.
      </p>
      <Link href="/login" className="text-center text-sm text-primary hover:underline">
        Back to sign in
      </Link>
    </form>
  );
}
