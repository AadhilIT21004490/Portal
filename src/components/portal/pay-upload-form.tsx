"use client";

import * as React from "react";
import { useRouter } from "next/navigation";
import { toast } from "@/components/kit";
import { Button } from "@/components/ui/button";
import { Field } from "@/components/ui/field";
import { FormMessage } from "@/components/ui/form-message";
import { SelectField } from "@/components/ui/select-field";
import { FileUploader, type UploadedFile } from "@/components/upload/file-uploader";
import { submitPaymentAction } from "@/app/(student)/portal/actions";
import { PAYMENT_CURRENCIES } from "@/lib/currency";
import { formatBytes } from "@/lib/files";
import { PAYMENT_METHODS } from "@/lib/registration";

export interface PayableInstalment {
  number: number;
  label: string;
  /** Still to pay on it, as a plain amount ("45000.00"). */
  remaining: string;
}

/**
 * FR-15.4: pick the payment, enter the details and attach the receipt (PDF or
 * image, up to 10 MB each). Receipts upload under a random draft key first
 * and move onto the payment when it is sent.
 */
export function PayUploadForm({
  enrolmentId,
  currency,
  instalments,
  today,
}: {
  enrolmentId: string;
  currency: string;
  instalments: PayableInstalment[];
  today: string;
}) {
  const router = useRouter();
  const [draftKey] = React.useState(() => crypto.randomUUID());
  const [receipts, setReceipts] = React.useState<UploadedFile[]>([]);
  const [instalment, setInstalment] = React.useState(String(instalments[0]?.number ?? ""));
  const [pending, setPending] = React.useState(false);
  const [error, setError] = React.useState<string | null>(null);
  const [fieldErrors, setFieldErrors] = React.useState<Record<string, string>>({});
  const chosen = instalments.find((i) => String(i.number) === instalment);

  async function onSubmit(e: React.FormEvent<HTMLFormElement>) {
    e.preventDefault();
    setError(null);
    setFieldErrors({});
    if (!receipts.length) {
      setError("Attach your receipt (PDF or photo), and wait until it shows as attached.");
      return;
    }
    setPending(true);
    const data = new FormData(e.currentTarget);
    data.set("draftKey", draftKey);
    const r = await submitPaymentAction(enrolmentId, data);
    setPending(false);
    if (!r.ok) {
      setError(r.error);
      setFieldErrors(r.fieldErrors ?? {});
      return;
    }
    toast.success(r.message ?? "Sent");
    router.push("/portal/payments");
    router.refresh();
  }

  return (
    <form onSubmit={onSubmit} className="grid gap-4" noValidate>
      {error && <FormMessage tone="error">{error}</FormMessage>}
      <SelectField
        label="Which payment"
        name="instalmentNo"
        value={instalment}
        onChange={(e) => setInstalment(e.target.value)}
        options={[
          ...instalments.map((i) => ({ value: String(i.number), label: i.label })),
          { value: "", label: "Other / not sure" },
        ]}
        error={fieldErrors.instalmentNo}
      />
      <div className="grid grid-cols-[1fr_7rem] gap-3">
        <Field
          key={instalment}
          label="Amount paid"
          name="amount"
          inputMode="decimal"
          defaultValue={chosen && chosen.remaining !== "0.00" ? chosen.remaining : ""}
          required
          error={fieldErrors.amount}
        />
        <SelectField
          label="Currency"
          name="currency"
          defaultValue={currency}
          options={PAYMENT_CURRENCIES.map((c) => ({ value: c, label: c }))}
          error={fieldErrors.currency}
        />
      </div>
      <Field
        label="Payment date"
        name="paidOn"
        type="date"
        defaultValue={today}
        max={today}
        required
        error={fieldErrors.paidOn}
      />
      <SelectField
        label="How you paid"
        name="method"
        defaultValue="Bank transfer"
        options={PAYMENT_METHODS.map((m) => ({ value: m, label: m }))}
        error={fieldErrors.method}
      />
      <Field label="Bank name" name="bankName" error={fieldErrors.bankName} />
      <Field label="Receipt or reference number" name="receiptNo" error={fieldErrors.receiptNo} />

      <div className="grid gap-2" data-slot="receipts">
        <p className="text-sm font-medium">Receipt</p>
        {receipts.length > 0 && (
          <ul className="grid gap-1 text-sm" aria-label="Attached receipts">
            {receipts.map((f) => (
              <li
                key={f.id}
                className="flex justify-between gap-2 rounded-lg bg-success-50 px-3 py-2 text-success"
              >
                <span className="truncate">{f.name}</span>
                {f.size !== null && <span className="shrink-0">{formatBytes(f.size)}</span>}
              </li>
            ))}
          </ul>
        )}
        {receipts.length < 3 && (
          <FileUploader
            ownerType="student_receipt_draft"
            ownerId={draftKey}
            kind="receipt"
            maxFiles={3}
            existingCount={receipts.length}
            hideDone
            label="Add a photo or PDF of your receipt"
            onUploaded={(f) => {
              setReceipts((r) => [...r, f]);
            }}
          />
        )}
      </div>

      <Button type="submit" disabled={pending} className="w-full tab:w-auto tab:justify-self-start">
        {pending ? "Sending…" : "Send for checking"}
      </Button>
      <p className="text-xs text-muted">
        It shows as &ldquo;Awaiting check&rdquo; until ACL confirms it. You get a notification and
        an email either way.
      </p>
    </form>
  );
}
