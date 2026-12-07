"use client";

import * as React from "react";
import { useRouter } from "next/navigation";
import { Check, Loader2 } from "lucide-react";
import { COURSE_TONES, type CourseTone, toast } from "@/components/kit";
import { Button } from "@/components/ui/button";
import { Card, CardTitle } from "@/components/ui/card";
import { Checkbox } from "@/components/ui/checkbox";
import { Field } from "@/components/ui/field";
import { FormMessage } from "@/components/ui/form-message";
import { Label } from "@/components/ui/label";
import { SelectField } from "@/components/ui/select-field";
import { TextareaField } from "@/components/ui/textarea-field";
import { cn } from "@/lib/cn";
import { PAYMENT_CURRENCIES } from "@/lib/currency";
import { formatAmount } from "@/lib/money";
import { MOCK_PACKAGES, MODULE_COUNT, PLAN_LABELS } from "@/lib/courses";
import type { IdResult } from "./actions";
import type { CourseFormValues } from "./form-values";

const TONE_LABELS: Record<CourseTone, string> = {
  navy: "Navy",
  midnight: "Midnight",
  royal: "Royal blue",
  coral: "Coral",
  ember: "Ember",
};

/** Add or edit a course (FR-2.5). Submits through onSubmit so a failed save keeps what was typed. */
export function CourseForm({
  initial,
  submitLabel,
  kindLocked = false,
  action,
}: {
  initial: CourseFormValues;
  submitLabel: string;
  /** The kind cannot change once the course has batches or sessions. */
  kindLocked?: boolean;
  action: (form: FormData) => Promise<IdResult>;
}) {
  const router = useRouter();
  const [kind, setKind] = React.useState(initial.kind);
  const [hasAssessments, setHasAssessments] = React.useState(initial.hasAssessments);
  const [colour, setColour] = React.useState<CourseTone>(initial.colour);
  const [pending, setPending] = React.useState(false);
  const [error, setError] = React.useState<string | null>(null);
  const [fieldErrors, setFieldErrors] = React.useState<Record<string, string>>({});
  const fe = (name: string) => fieldErrors[name];
  const isMock = kind === "mock";

  async function onSubmit(e: React.FormEvent<HTMLFormElement>) {
    e.preventDefault();
    setPending(true);
    setError(null);
    setFieldErrors({});
    try {
      const r = await action(new FormData(e.currentTarget));
      if (!r.ok) {
        setError(r.error);
        setFieldErrors(r.fieldErrors ?? {});
        return;
      }
      toast.success(r.message ?? "Saved");
      if (r.id) router.push(`/admin/courses/${r.id}`);
      router.refresh();
    } catch {
      setError("Something went wrong. Try again.");
    } finally {
      setPending(false);
    }
  }

  const fee = (v: string) => (v ? formatAmount(v) : "");

  return (
    <form onSubmit={onSubmit} className="grid gap-5" noValidate>
      {error && <FormMessage tone="error">{error}</FormMessage>}

      <Card className="grid gap-4">
        <CardTitle>Course</CardTitle>
        <div className="grid gap-4 tab:grid-cols-[1fr_12rem]">
          <Field
            label="Course name"
            name="name"
            defaultValue={initial.name}
            required
            error={fe("name")}
          />
          <Field
            label="Code"
            name="code"
            defaultValue={initial.code}
            required
            hint="Short, e.g. QSP"
            className="uppercase"
            error={fe("code")}
          />
        </div>
        <TextareaField
          label="Description (optional)"
          name="description"
          defaultValue={initial.description}
          rows={3}
          error={fe("description")}
        />
        <fieldset className="grid gap-2" disabled={kindLocked}>
          <legend className="mb-1 text-sm font-medium">Kind of course</legend>
          <div className="grid gap-2 tab:grid-cols-2">
            {(
              [
                [
                  "class",
                  "Class course",
                  "Runs in batches with a class calendar, e.g. QS Practice",
                ],
                [
                  "mock",
                  "Mock interview program",
                  "Runs in sessions; candidates buy 1, 2 or 3 mocks",
                ],
              ] as const
            ).map(([value, title, hint]) => (
              <label
                key={value}
                className={cn(
                  "flex cursor-pointer gap-3 rounded-xl border p-3 text-sm has-disabled:cursor-not-allowed has-disabled:opacity-60",
                  kind === value ? "border-primary bg-primary-50" : "border-line bg-white",
                )}
              >
                <input
                  type="radio"
                  name="kind"
                  value={value}
                  checked={kind === value}
                  onChange={() => setKind(value)}
                  className="mt-0.5 accent-primary"
                />
                <span>
                  <span className="block font-medium">{title}</span>
                  <span className="text-xs text-muted">{hint}</span>
                </span>
              </label>
            ))}
          </div>
          {kindLocked && (
            <>
              <input type="hidden" name="kind" value={kind} />
              <p className="text-xs text-muted">
                Fixed because the course already has {isMock ? "sessions" : "batches"}.
              </p>
            </>
          )}
        </fieldset>
      </Card>

      <Card className="grid gap-4">
        <CardTitle>Fees</CardTitle>
        <SelectField
          label="Currency"
          name="currency"
          defaultValue={initial.currency}
          options={PAYMENT_CURRENCIES.map((c) => ({ value: c, label: c }))}
          className="max-w-40"
          error={fe("currency")}
        />
        {isMock ? (
          <div className="grid gap-4 tab:grid-cols-3">
            {MOCK_PACKAGES.map((n) => (
              <Field
                key={n}
                label={`Price for ${n} mock${n > 1 ? "s" : ""}`}
                name={`mockPrice${n}`}
                inputMode="decimal"
                defaultValue={fee(initial.mockPrices[String(n)] ?? "")}
                error={fe(`mockPrice${n}`)}
              />
            ))}
          </div>
        ) : (
          <>
            <Field
              label="Default course fee"
              name="defaultFee"
              inputMode="decimal"
              defaultValue={fee(initial.defaultFee)}
              hint="New batches start with this fee; each batch can change it."
              className="max-w-60"
              error={fe("defaultFee")}
            />
            <fieldset className="grid gap-2">
              <legend className="mb-1 text-sm font-medium">Payment plans allowed</legend>
              {[1, 2, 3].map((n) => (
                <Checkbox
                  key={n}
                  name="plansAllowed"
                  value={n}
                  defaultChecked={initial.plansAllowed.includes(n)}
                  label={PLAN_LABELS[n]}
                />
              ))}
              {fe("plansAllowed") && <p className="text-xs text-danger">{fe("plansAllowed")}</p>}
            </fieldset>
            <SelectField
              label="Default plan"
              name="defaultPlan"
              defaultValue={String(initial.defaultPlan)}
              options={[1, 2, 3].map((n) => ({ value: String(n), label: PLAN_LABELS[n]! }))}
              className="max-w-80"
              error={fe("defaultPlan")}
            />
          </>
        )}
      </Card>

      {!isMock && (
        <Card className="grid gap-4">
          <CardTitle>Module assessments</CardTitle>
          <Checkbox
            name="hasAssessments"
            checked={hasAssessments}
            onChange={(e) => setHasAssessments(e.currentTarget.checked)}
            label="This course has six module assessments"
            hint="Adds the Assessments section to each batch (FR-11.1). Used by Advanced QS'ing."
          />
          {hasAssessments && (
            <div className="grid gap-4 tab:grid-cols-2">
              {Array.from({ length: MODULE_COUNT }, (_, i) => (
                <Field
                  key={i}
                  label={`Module ${i + 1} name`}
                  name={`module${i + 1}`}
                  defaultValue={initial.moduleNames[i] ?? ""}
                  error={fe(`module${i + 1}`)}
                />
              ))}
            </div>
          )}
        </Card>
      )}

      <Card className="grid gap-3">
        <CardTitle>Tile colour</CardTitle>
        <p className="text-sm text-muted">Shades of the ACL navy and orange only.</p>
        <div role="radiogroup" aria-label="Tile colour" className="flex flex-wrap gap-3">
          {(Object.keys(COURSE_TONES) as CourseTone[]).map((tone) => (
            <Label
              key={tone}
              className={cn(
                "flex cursor-pointer items-center gap-2 rounded-xl border p-2 pr-3",
                colour === tone ? "border-primary ring-2 ring-primary-200" : "border-line",
              )}
            >
              <input
                type="radio"
                name="colour"
                value={tone}
                checked={colour === tone}
                onChange={() => setColour(tone)}
                className="sr-only"
              />
              <span
                className={cn(
                  "flex size-8 items-center justify-center rounded-lg",
                  COURSE_TONES[tone].bg,
                  COURSE_TONES[tone].text,
                )}
                aria-hidden
              >
                {colour === tone && <Check className="size-4" />}
              </span>
              {TONE_LABELS[tone]}
            </Label>
          ))}
        </div>
        {fe("colour") && <p className="text-xs text-danger">{fe("colour")}</p>}
      </Card>

      <div className="flex justify-end gap-2">
        <Button type="button" variant="outline" onClick={() => router.back()} disabled={pending}>
          Cancel
        </Button>
        <Button type="submit" disabled={pending}>
          {pending && <Loader2 className="animate-spin" />}
          {submitLabel}
        </Button>
      </div>
    </form>
  );
}
