"use client";

import * as React from "react";
import { useRouter } from "next/navigation";
import { toast } from "@/components/kit";
import { Button } from "@/components/ui/button";
import { Field } from "@/components/ui/field";
import { FormMessage } from "@/components/ui/form-message";
import { SelectField } from "@/components/ui/select-field";
import { updateMyContactAction } from "@/app/(student)/portal/actions";
import { COUNTRIES, TIME_ZONES } from "@/lib/registration";

/** FR-15.10: the student updates their phone (WhatsApp) and location. */
export function ContactForm({
  values,
}: {
  values: { whatsapp: string; country: string; city: string; timezone: string };
}) {
  const router = useRouter();
  const [pending, setPending] = React.useState(false);
  const [error, setError] = React.useState<string | null>(null);
  const [fieldErrors, setFieldErrors] = React.useState<Record<string, string>>({});
  const countries =
    COUNTRIES.includes(values.country as (typeof COUNTRIES)[number]) || !values.country
      ? [...COUNTRIES]
      : [values.country, ...COUNTRIES];
  return (
    <form
      className="grid gap-4"
      noValidate
      onSubmit={async (e) => {
        e.preventDefault();
        setPending(true);
        setError(null);
        const r = await updateMyContactAction(new FormData(e.currentTarget));
        setPending(false);
        if (!r.ok) {
          setError(r.error);
          setFieldErrors(r.fieldErrors ?? {});
          return;
        }
        setFieldErrors({});
        toast.success(r.message ?? "Saved");
        router.refresh();
      }}
    >
      {error && <FormMessage tone="error">{error}</FormMessage>}
      <Field
        label="WhatsApp number"
        name="whatsapp"
        type="tel"
        autoComplete="tel"
        defaultValue={values.whatsapp}
        hint="With country code, e.g. +94 77 123 4567"
        error={fieldErrors.whatsapp}
      />
      <SelectField
        label="Country"
        name="country"
        defaultValue={values.country}
        options={[
          { value: "", label: "Choose" },
          ...countries.map((c) => ({ value: c, label: c })),
        ]}
        error={fieldErrors.country}
      />
      <Field label="City" name="city" defaultValue={values.city} error={fieldErrors.city} />
      <SelectField
        label="Time zone"
        name="timezone"
        defaultValue={values.timezone}
        options={[
          { value: "", label: "Sri Lanka time" },
          ...TIME_ZONES.map((t) => ({ value: t.value, label: t.label })),
        ]}
        hint="Mock interview times are also shown in it"
        error={fieldErrors.timezone}
      />
      <Button type="submit" disabled={pending} className="w-full tab:w-auto tab:justify-self-start">
        {pending ? "Saving…" : "Save details"}
      </Button>
    </form>
  );
}
