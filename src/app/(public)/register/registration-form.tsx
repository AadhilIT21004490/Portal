"use client";

import * as React from "react";
import { ArrowLeft, ArrowRight, CheckCircle2, ExternalLink, Loader2 } from "lucide-react";
import { FileChip } from "@/components/kit";
import { Turnstile } from "@/components/turnstile";
import { Button } from "@/components/ui/button";
import { Checkbox } from "@/components/ui/checkbox";
import { Field } from "@/components/ui/field";
import { FormMessage } from "@/components/ui/form-message";
import { SelectField } from "@/components/ui/select-field";
import { FileUploader, type UploadedFile } from "@/components/upload/file-uploader";
import { cn } from "@/lib/cn";
import { PAYMENT_CURRENCIES } from "@/lib/currency";
import {
  CASE_STUDY_FILES,
  COUNTRIES,
  CV_FILES,
  DECLARATIONS,
  HEARD_FROM,
  ID_TYPES,
  PAYMENT_METHODS,
  QUALIFICATIONS,
  RECEIPT_FILES,
  registrationSchemas,
  STEP_TITLES,
  TIME_ZONES,
  WORK_STATUSES,
} from "@/lib/registration";
import { submitRegistrationAction } from "./actions";

export interface RegistrationFormProps {
  kind: "class" | "mock";
  batchId: string;
  courseName: string;
  batchCode: string;
  batchDates: string | null;
  currency: string;
  /** Allowed plans with their instalment amounts, already formatted. */
  plans: { plan: number; label: string; amounts: string[] }[];
  defaultPlan: number;
  /** Mock packages: number of mocks -> formatted price. */
  mockPrices: { count: number; price: string }[];
  policyAvailable: boolean;
  turnstileSiteKey: string | null;
}

type FileSlot = "receipts" | "cv" | "caseStudies";
const SLOT_OWNER: Record<FileSlot, string> = {
  receipts: "registration_receipt",
  cv: "registration_cv",
  caseStudies: "registration_case_study",
};

const UPLOAD_URLS = {
  presignUrl: "/api/register/uploads/presign",
  completeUrl: "/api/register/uploads/complete",
};

/** Fields on each step, for jumping back to the first step with an error. */
const STEP_FIELDS: string[][] = [
  ["fullName", "email", "whatsapp", "country", "city"],
  ["idType", "idNumber"],
  [
    "workStatus",
    "jobTitle",
    "company",
    "highestQualification",
    "heardFrom",
    "targetRole",
    "experienceYears",
    "timezone",
    "cv",
    "caseStudies",
  ],
  [
    "plan",
    "mockPackage",
    "amountPaid",
    "currency",
    "paymentDate",
    "paymentMethod",
    "bankName",
    "receiptNo",
    "receipts",
  ],
  ["detailsCorrect", "termsAccepted", "dataConsent", "whatsappOptIn", "newsletterOptIn"],
];

/**
 * Online registration (FR-16.1 to FR-16.8, FR-12.3). One form: on phones one
 * step per screen with a progress bar, Back and Next (Next is blocked until the
 * step is valid); from 600 px every step shows on one page.
 */
export function RegistrationForm(props: RegistrationFormProps) {
  const { kind } = props;
  const formRef = React.useRef<HTMLFormElement>(null);
  const [draftKey] = React.useState(() => crypto.randomUUID());
  const [step, setStep] = React.useState(0);
  const [errors, setErrors] = React.useState<Record<string, string>>({});
  const [formError, setFormError] = React.useState<string | null>(null);
  const [files, setFiles] = React.useState<Record<FileSlot, UploadedFile[]>>({
    receipts: [],
    cv: [],
    caseStudies: [],
  });
  const [idType, setIdType] = React.useState("");
  const [token, setToken] = React.useState<string | null>(null);
  const [pending, setPending] = React.useState(false);
  const [done, setDone] = React.useState(false);
  const schemas = registrationSchemas(kind);
  const last = schemas.length - 1;

  function values() {
    return Object.fromEntries(
      [...new FormData(formRef.current!).entries()].filter(([, v]) => typeof v === "string"),
    ) as Record<string, string>;
  }

  /** Errors for one step: its schema plus the file counts it needs. */
  function stepErrors(i: number, v: Record<string, string>) {
    const out: Record<string, string> = {};
    const r = schemas[i]!.safeParse(v);
    if (!r.success)
      for (const issue of r.error.issues) out[String(issue.path[0])] ??= issue.message;
    if (i === 2 && kind === "mock" && files.cv.length < CV_FILES.min) out.cv = "Upload your CV";
    if (i === 3) {
      if (files.receipts.length < RECEIPT_FILES.min) out.receipts = "Upload your payment receipt";
      if (kind === "mock" && !v.mockPackage) out.mockPackage = "Choose how many mocks";
    }
    return out;
  }

  function next() {
    const e = stepErrors(step, values());
    setErrors(e);
    if (Object.keys(e).length) return focusFirstError(e);
    setStep((s) => Math.min(last, s + 1));
    window.scrollTo({ top: 0, behavior: "smooth" });
  }

  function focusFirstError(e: Record<string, string>) {
    const name = Object.keys(e)[0];
    requestAnimationFrame(() =>
      formRef.current
        ?.querySelector<HTMLElement>(`[name="${name}"], [data-slot="${name}"]`)
        ?.focus(),
    );
  }

  async function onSubmit(ev: React.FormEvent<HTMLFormElement>) {
    ev.preventDefault();
    const v = values();
    const all: Record<string, string> = {};
    let firstBad = -1;
    schemas.forEach((_, i) => {
      const e = stepErrors(i, v);
      if (Object.keys(e).length && firstBad < 0) firstBad = i;
      Object.assign(all, e);
    });
    setErrors(all);
    if (firstBad >= 0) {
      setStep(firstBad);
      setFormError("Check the highlighted answers");
      return focusFirstError(all);
    }
    setPending(true);
    setFormError(null);
    try {
      const r = await submitRegistrationAction(new FormData(formRef.current!));
      if (r.ok) {
        setDone(true);
        window.scrollTo({ top: 0 });
        return;
      }
      setFormError(r.error);
      if (r.fieldErrors) {
        setErrors(r.fieldErrors);
        const bad = STEP_FIELDS.findIndex((f) => f.some((n) => n in r.fieldErrors!));
        if (bad >= 0) setStep(bad);
      }
    } catch {
      setFormError("Something went wrong. Check your connection and try again.");
    } finally {
      setPending(false);
    }
  }

  /** A finished upload also clears that slot's "Upload your …" message. */
  function addFile(slot: FileSlot, f: UploadedFile) {
    setFiles((s) => ({ ...s, [slot]: [...s[slot], f] }));
    setErrors((e) => {
      const rest = { ...e };
      delete rest[slot];
      return rest;
    });
  }

  async function removeFile(slot: FileSlot, id: string) {
    await fetch("/api/register/uploads/discard", {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ fileId: id, draftKey }),
    });
    setFiles((f) => ({ ...f, [slot]: f[slot].filter((x) => x.id !== id) }));
  }

  if (done) return <ThankYou courseName={props.courseName} batchCode={props.batchCode} />;

  const e = (n: string) => errors[n];
  const stepClass = (i: number) => cn("grid gap-4", i !== step && "hidden tab:grid");

  return (
    <form ref={formRef} onSubmit={onSubmit} noValidate className="grid gap-6">
      <input type="hidden" name="batchId" value={props.batchId} />
      <input type="hidden" name="draftKey" value={draftKey} />
      {token && <input type="hidden" name="cf-turnstile-response" value={token} />}

      {/* Phone progress (FR-16.2) */}
      <div className="tab:hidden" aria-live="polite">
        <div className="mb-1.5 flex justify-between text-xs text-muted">
          <span>
            Step {step + 1} of {schemas.length}: {STEP_TITLES[step]}
          </span>
          <span className="tabular-nums">{Math.round(((step + 1) / schemas.length) * 100)}%</span>
        </div>
        <div
          className="h-2 overflow-hidden rounded-full bg-primary-50"
          role="progressbar"
          aria-valuenow={step + 1}
          aria-valuemin={1}
          aria-valuemax={schemas.length}
          aria-label="Registration progress"
        >
          <div
            className="h-full rounded-full bg-accent transition-all"
            style={{ width: `${((step + 1) / schemas.length) * 100}%` }}
          />
        </div>
      </div>

      {formError && <FormMessage tone="error">{formError}</FormMessage>}

      {/* Step 1: Course & details (FR-16.3) */}
      <Section index={0} className={stepClass(0)}>
        <div className="rounded-xl bg-primary-50 px-4 py-3 text-sm">
          <p className="font-semibold text-primary">
            {props.courseName} · {props.batchCode}
          </p>
          {props.batchDates && <p className="text-muted">{props.batchDates}</p>}
        </div>
        <Field
          label="Full name (as on your ID)"
          name="fullName"
          autoComplete="name"
          error={e("fullName")}
        />
        <Field
          label="Email"
          name="email"
          type="email"
          autoComplete="email"
          inputMode="email"
          error={e("email")}
          hint="Your portal username"
        />
        <Field
          label="WhatsApp number"
          name="whatsapp"
          type="tel"
          autoComplete="tel"
          inputMode="tel"
          placeholder="+94 77 123 4567"
          hint="With your country code"
          error={e("whatsapp")}
        />
        <div className="grid gap-4 tab:grid-cols-2">
          <Field
            label="Country"
            name="country"
            list="countries"
            autoComplete="country-name"
            error={e("country")}
          />
          <Field label="City" name="city" autoComplete="address-level2" error={e("city")} />
        </div>
        <datalist id="countries">
          {COUNTRIES.map((c) => (
            <option key={c} value={c} />
          ))}
        </datalist>
      </Section>

      {/* Step 2: Identity (FR-16.4) */}
      <Section index={1} className={stepClass(1)}>
        <SelectField
          label="ID type"
          name="idType"
          value={idType}
          onChange={(ev) => setIdType(ev.currentTarget.value)}
          options={[
            { value: "", label: "Choose…" },
            ...ID_TYPES.map((t) => ({ value: t.value, label: t.label })),
          ]}
          error={e("idType")}
        />
        <Field
          label="ID number"
          name="idNumber"
          autoComplete="off"
          hint={ID_TYPES.find((t) => t.value === idType)?.hint ?? "Choose the ID type first"}
          error={e("idNumber")}
        />
        <p className="text-xs text-muted">Only ACL staff can see your ID number.</p>
      </Section>

      {/* Step 3: Work, study & course questions (FR-16.5, FR-12.3) */}
      <Section index={2} className={stepClass(2)}>
        <SelectField
          label="Are you working or studying?"
          name="workStatus"
          defaultValue=""
          options={[
            { value: "", label: "Choose…" },
            ...WORK_STATUSES.map((w) => ({ value: w.value, label: w.label })),
          ]}
          error={e("workStatus")}
        />
        <div className="grid gap-4 tab:grid-cols-2">
          <Field
            label="Job title (optional)"
            name="jobTitle"
            autoComplete="organization-title"
            error={e("jobTitle")}
          />
          <Field
            label="Company (optional)"
            name="company"
            autoComplete="organization"
            error={e("company")}
          />
        </div>
        <SelectField
          label="Highest qualification"
          name="highestQualification"
          defaultValue=""
          options={[
            { value: "", label: "Choose…" },
            ...QUALIFICATIONS.map((q) => ({ value: q, label: q })),
          ]}
          error={e("highestQualification")}
        />
        <SelectField
          label="How did you hear about ACL?"
          name="heardFrom"
          defaultValue=""
          options={[
            { value: "", label: "Choose…" },
            ...HEARD_FROM.map((h) => ({ value: h, label: h })),
          ]}
          error={e("heardFrom")}
        />
        {kind === "mock" && (
          <>
            <Field
              label="Target role or pathway"
              name="targetRole"
              placeholder="e.g. RICS APC, MRICS"
              error={e("targetRole")}
            />
            <div className="grid gap-4 tab:grid-cols-2">
              <Field
                label="Years of experience"
                name="experienceYears"
                inputMode="numeric"
                error={e("experienceYears")}
              />
              <SelectField
                label="Your time zone"
                name="timezone"
                defaultValue=""
                options={[
                  { value: "", label: "Choose…" },
                  ...TIME_ZONES.map((t) => ({ value: t.value, label: t.label })),
                ]}
                hint="Interview times are shown in Sri Lanka time and yours"
                error={e("timezone")}
              />
            </div>
            <Uploads
              label="Your CV (PDF or Word, up to 10 MB)"
              slot="cv"
              max={CV_FILES.max}
              files={files.cv}
              error={e("cv")}
              draftKey={draftKey}
              onAdd={(f) => addFile("cv", f)}
              onRemove={(id) => void removeFile("cv", id)}
            />
            <Uploads
              label="Case study reports (optional, up to 3)"
              slot="caseStudies"
              max={CASE_STUDY_FILES.max}
              files={files.caseStudies}
              error={e("caseStudies")}
              draftKey={draftKey}
              onAdd={(f) => addFile("caseStudies", f)}
              onRemove={(id) => void removeFile("caseStudies", id)}
            />
          </>
        )}
      </Section>

      {/* Step 4: Payment & receipt (FR-16.6) */}
      <Section index={3} className={stepClass(3)}>
        {kind === "mock" ? (
          <fieldset className="grid gap-2" data-slot="mockPackage" tabIndex={-1}>
            <legend className="mb-1 text-sm font-medium">How many mock interviews?</legend>
            <input type="hidden" name="plan" value="1" />
            {props.mockPrices.map((m) => (
              <Choice
                key={m.count}
                name="mockPackage"
                value={String(m.count)}
                title={`${m.count} mock${m.count > 1 ? "s" : ""}`}
                detail={m.price}
              />
            ))}
            {e("mockPackage") && <p className="text-xs text-danger">{e("mockPackage")}</p>}
          </fieldset>
        ) : (
          <fieldset className="grid gap-2">
            <legend className="mb-1 text-sm font-medium">Payment plan</legend>
            {props.plans.map((p) => (
              <Choice
                key={p.plan}
                name="plan"
                value={String(p.plan)}
                defaultChecked={p.plan === props.defaultPlan}
                title={p.label}
                detail={p.amounts.join(" + ")}
              />
            ))}
            {e("plan") && <p className="text-xs text-danger">{e("plan")}</p>}
          </fieldset>
        )}
        <div className="grid gap-4 tab:grid-cols-[1fr_9rem]">
          <Field
            label="Amount paid"
            name="amountPaid"
            inputMode="decimal"
            error={e("amountPaid")}
          />
          <SelectField
            label="Currency"
            name="currency"
            defaultValue={props.currency}
            options={PAYMENT_CURRENCIES.map((c) => ({ value: c, label: c }))}
            error={e("currency")}
          />
        </div>
        <div className="grid gap-4 tab:grid-cols-2">
          <Field label="Payment date" name="paymentDate" type="date" error={e("paymentDate")} />
          <SelectField
            label="How did you pay?"
            name="paymentMethod"
            defaultValue=""
            options={[
              { value: "", label: "Choose…" },
              ...PAYMENT_METHODS.map((m) => ({ value: m, label: m })),
            ]}
            error={e("paymentMethod")}
          />
        </div>
        <div className="grid gap-4 tab:grid-cols-2">
          <Field label="Bank name" name="bankName" error={e("bankName")} />
          <Field
            label="Receipt or reference number (optional)"
            name="receiptNo"
            error={e("receiptNo")}
          />
        </div>
        <Uploads
          label="Payment receipt (JPG, PNG or PDF, up to 10 MB, 1 to 3 files)"
          slot="receipts"
          max={RECEIPT_FILES.max}
          files={files.receipts}
          error={e("receipts")}
          draftKey={draftKey}
          onAdd={(f) => addFile("receipts", f)}
          onRemove={(id) => void removeFile("receipts", id)}
        />
      </Section>

      {/* Step 5: Confirm & submit (FR-16.7) */}
      <Section index={4} className={stepClass(4)}>
        <div className="grid gap-3">
          {(Object.keys(DECLARATIONS) as (keyof typeof DECLARATIONS)[]).map((k) => (
            <div key={k}>
              <Checkbox
                name={k}
                label={
                  k === "termsAccepted" && props.policyAvailable ? (
                    <>
                      {DECLARATIONS[k]}{" "}
                      <a
                        href="/api/register/policy"
                        target="_blank"
                        rel="noopener noreferrer"
                        className="inline-flex items-center gap-0.5 text-primary underline"
                      >
                        Read the policy <ExternalLink className="size-3" aria-hidden />
                      </a>
                    </>
                  ) : (
                    DECLARATIONS[k]
                  )
                }
              />
              {e(k) && <p className="mt-1 ml-6.5 text-xs text-danger">{e(k)}</p>}
            </div>
          ))}
        </div>
        <div className="grid gap-3 border-t border-line pt-4">
          <Checkbox name="whatsappOptIn" label="Add me to the batch WhatsApp group (optional)" />
          <Checkbox
            name="newsletterOptIn"
            label="Send me news about future ACL courses (optional)"
          />
        </div>
        <Turnstile siteKey={props.turnstileSiteKey} onToken={setToken} />
      </Section>

      {/* Phone navigation */}
      <div className="flex gap-3 tab:hidden">
        {step > 0 && (
          <Button
            type="button"
            variant="outline"
            onClick={() => setStep((s) => s - 1)}
            className="flex-1"
          >
            <ArrowLeft /> Back
          </Button>
        )}
        {step < last ? (
          <Button type="button" onClick={next} className="flex-1">
            Next <ArrowRight />
          </Button>
        ) : (
          <Button type="submit" disabled={pending} className="flex-1">
            {pending && <Loader2 className="animate-spin" />} Submit registration
          </Button>
        )}
      </div>
      <Button type="submit" disabled={pending} className="hidden justify-self-end tab:inline-flex">
        {pending && <Loader2 className="animate-spin" />} Submit registration
      </Button>
    </form>
  );
}

function Section({
  index,
  className,
  children,
}: {
  index: number;
  className: string;
  children: React.ReactNode;
}) {
  return (
    <section
      aria-labelledby={`step-${index}`}
      className={cn(className, "tab:rounded-2xl tab:border tab:border-line tab:bg-white tab:p-6")}
    >
      <h2 id={`step-${index}`} className="text-lg font-semibold text-primary">
        <span className="hidden text-muted tab:inline">{index + 1}. </span>
        {STEP_TITLES[index]}
      </h2>
      {children}
    </section>
  );
}

function Choice({
  name,
  value,
  title,
  detail,
  defaultChecked,
}: {
  name: string;
  value: string;
  title: string;
  detail: string;
  defaultChecked?: boolean;
}) {
  return (
    <label className="flex cursor-pointer items-start gap-3 rounded-xl border border-line bg-white p-3 text-sm has-checked:border-primary has-checked:bg-primary-50">
      <input
        type="radio"
        name={name}
        value={value}
        defaultChecked={defaultChecked}
        className="mt-0.5 accent-primary"
      />
      <span>
        <span className="block font-medium">{title}</span>
        <span className="text-xs text-muted">{detail}</span>
      </span>
    </label>
  );
}

function Uploads({
  label,
  slot,
  max,
  files,
  error,
  draftKey,
  onAdd,
  onRemove,
}: {
  label: string;
  slot: FileSlot;
  max: number;
  files: UploadedFile[];
  error?: string;
  draftKey: string;
  onAdd: (f: UploadedFile) => void;
  onRemove: (id: string) => void;
}) {
  return (
    <div className="grid gap-2" data-slot={slot} tabIndex={-1}>
      <p className="text-sm font-medium">{label}</p>
      {files.length > 0 && (
        <ul className="flex flex-wrap gap-2">
          {files.map((f) => (
            <li key={f.id}>
              <FileChip name={f.name} size={f.size ?? undefined} onRemove={() => onRemove(f.id)} />
            </li>
          ))}
        </ul>
      )}
      {files.length < max && (
        <FileUploader
          ownerType={SLOT_OWNER[slot]}
          ownerId={draftKey}
          kind={slot === "receipts" ? "receipt" : "document"}
          maxFiles={max}
          existingCount={files.length}
          hideDone
          {...UPLOAD_URLS}
          completeExtra={{ draftKey }}
          onUploaded={onAdd}
        />
      )}
      {error && <p className="text-xs text-danger">{error}</p>}
    </div>
  );
}

function ThankYou({ courseName, batchCode }: { courseName: string; batchCode: string }) {
  return (
    <div className="flex flex-col items-center gap-3 rounded-2xl border border-line bg-white px-6 py-12 text-center">
      <CheckCircle2 className="size-12 text-success" aria-hidden />
      <h2 className="text-xl font-semibold text-primary">Thank you, your registration is in</h2>
      <p className="max-w-md text-sm text-muted">
        We received your registration for {courseName} ({batchCode}) and emailed you a copy. We will
        check your details and payment, then email your portal sign-in details.
      </p>
    </div>
  );
}
