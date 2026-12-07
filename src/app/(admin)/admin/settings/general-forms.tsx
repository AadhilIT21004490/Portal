"use client";

import { useActionState } from "react";
import { Field } from "@/components/ui/field";
import { FormMessage } from "@/components/ui/form-message";
import { SubmitButton } from "@/components/ui/submit-button";
import type { Contact } from "@/server/services/settings";
import { saveContactAction, saveTaxRateAction } from "./actions";

export function TaxRateForm({ percent }: { percent: string | null }) {
  const [state, action] = useActionState(saveTaxRateAction, null);
  return (
    <form action={action} className="grid gap-4" noValidate>
      {state?.ok && <FormMessage tone="success">{state.message}</FormMessage>}
      <Field
        label="Income tax rate (%)"
        name="percent"
        inputMode="decimal"
        defaultValue={percent ?? ""}
        placeholder="Not set"
        className="max-w-40"
        hint="Set by ACL's accountant (open item O-1). Tax is estimated on positive profit only."
        error={state && !state.ok ? (state.fieldErrors?.percent ?? state.error) : undefined}
      />
      <SubmitButton className="justify-self-start">Save tax rate</SubmitButton>
    </form>
  );
}

export function ContactForm({ contact }: { contact: Contact }) {
  const [state, action] = useActionState(saveContactAction, null);
  const e = state && !state.ok ? state.fieldErrors : undefined;
  return (
    <form action={action} className="grid gap-4" noValidate>
      {state?.ok && <FormMessage tone="success">{state.message}</FormMessage>}
      {state && !state.ok && !e && <FormMessage tone="error">{state.error}</FormMessage>}
      <div className="grid gap-4 tab:grid-cols-2">
        <Field
          label="WhatsApp number"
          name="whatsapp"
          defaultValue={contact.whatsapp}
          error={e?.whatsapp}
        />
        <Field
          label="Email"
          name="email"
          type="email"
          defaultValue={contact.email}
          error={e?.email}
        />
        <Field
          label="Website address"
          name="website"
          type="url"
          defaultValue={contact.website}
          error={e?.website}
        />
        <Field
          label="Website label"
          name="websiteLabel"
          defaultValue={contact.websiteLabel}
          error={e?.websiteLabel}
        />
        <Field
          label="Facebook page URL"
          name="facebook"
          type="url"
          defaultValue={contact.facebook}
          placeholder="https://facebook.com/..."
          error={e?.facebook}
        />
        <Field
          label="LinkedIn page URL"
          name="linkedin"
          type="url"
          defaultValue={contact.linkedin}
          placeholder="https://linkedin.com/..."
          error={e?.linkedin}
        />
        <Field
          label="Instagram URL"
          name="instagram"
          type="url"
          defaultValue={contact.instagram}
          placeholder="https://instagram.com/..."
          error={e?.instagram}
        />
      </div>
      <SubmitButton className="justify-self-start">Save contact details</SubmitButton>
    </form>
  );
}
