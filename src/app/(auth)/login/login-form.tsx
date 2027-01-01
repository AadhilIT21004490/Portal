"use client";

import Link from "next/link";
import { useActionState, useState } from "react";
import { Field } from "@/components/ui/field";
import { FormMessage } from "@/components/ui/form-message";
import { SubmitButton } from "@/components/ui/submit-button";
import { loginAction, type LoginState } from "../actions";

export function LoginForm({ next, notice }: { next: string; notice?: string }) {
  const [state, action] = useActionState<LoginState, FormData>(loginAction, { step: "password" });
  // Kept in state so the 2FA step can resubmit them without asking again.
  const [email, setEmail] = useState("");
  const [password, setPassword] = useState("");
  const codeStep = state.step === "code";

  return (
    <form action={action} className="grid gap-4" noValidate>
      <div>
        <h1 className="text-xl font-semibold text-primary">
          {codeStep ? "Two-factor sign-in" : "Sign in"}
        </h1>
        <p className="mt-1 text-sm text-muted">
          {codeStep
            ? "Enter the 6-digit code from your authenticator app."
            : "ACL Academy admin and student portal"}
        </p>
      </div>
      {notice && !state.error && <FormMessage tone="success">{notice}</FormMessage>}
      {state.error && <FormMessage tone="error">{state.error}</FormMessage>}
      <input type="hidden" name="next" value={next} />

      <div className={codeStep ? "hidden" : "grid gap-4"}>
        <Field
          label="Email"
          name="email"
          type="email"
          autoComplete="username"
          required
          value={email}
          onChange={(e) => setEmail(e.target.value)}
        />
        <Field
          label="Password"
          name="password"
          type="password"
          autoComplete="current-password"
          required
          value={password}
          onChange={(e) => setPassword(e.target.value)}
        />
      </div>

      {codeStep && (
        <Field
          label="Authentication code"
          name="code"
          inputMode="numeric"
          autoComplete="one-time-code"
          pattern="[0-9]{6}"
          maxLength={6}
          required
          autoFocus
          placeholder="123456"
          className="text-center text-lg tracking-[0.4em]"
        />
      )}

      <SubmitButton className="w-full">{codeStep ? "Verify and sign in" : "Sign in"}</SubmitButton>
      {!codeStep && (
        <Link href="/forgot-password" className="text-center text-sm text-primary hover:underline">
          Student? Reset a forgotten password
        </Link>
      )}
    </form>
  );
}
