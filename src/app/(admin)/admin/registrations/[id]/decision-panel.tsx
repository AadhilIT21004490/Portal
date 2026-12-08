"use client";

import * as React from "react";
import { useRouter } from "next/navigation";
import { Check, Loader2, X } from "lucide-react";
import { FormDialog, toast } from "@/components/kit";
import { Button } from "@/components/ui/button";
import { Card, CardTitle } from "@/components/ui/card";
import { Field } from "@/components/ui/field";
import { FormMessage } from "@/components/ui/form-message";
import { SelectField } from "@/components/ui/select-field";
import { TextareaField } from "@/components/ui/textarea-field";
import { PLAN_LABELS } from "@/lib/courses";
import { PAYMENT_CURRENCIES } from "@/lib/currency";
import { formatAmount } from "@/lib/money";
import { approveRegistrationAction, rejectRegistrationAction } from "../actions";

/**
 * Approve (creates the account, enrolment, instalments and confirmed first
 * payment, and emails sign-in details) or reject with a reason (FR-12.2).
 */
export function DecisionPanel({
  id,
  isMock,
  currency: courseCurrency,
  plansAllowed,
  mockPrices,
  rates,
  defaults,
}: {
  id: string;
  isMock: boolean;
  currency: string;
  plansAllowed: number[];
  mockPrices: Record<string, string>;
  rates: Record<string, string | null>;
  defaults: Record<string, string>;
}) {
  const router = useRouter();
  const [currency, setCurrency] = React.useState(defaults.currency!);
  const [fee, setFee] = React.useState(formatAmount(defaults.fee!));
  const [pending, setPending] = React.useState(false);
  const [error, setError] = React.useState<string | null>(null);
  const [fieldErrors, setFieldErrors] = React.useState<Record<string, string>>({});
  const fe = (n: string) => fieldErrors[n];

  async function approve(e: React.FormEvent<HTMLFormElement>) {
    e.preventDefault();
    setPending(true);
    setError(null);
    setFieldErrors({});
    try {
      const r = await approveRegistrationAction(id, new FormData(e.currentTarget));
      if (!r.ok) {
        setError(r.error);
        setFieldErrors(r.fieldErrors ?? {});
        return;
      }
      toast.success(r.message ?? "Approved");
      router.refresh();
    } catch {
      setError("Something went wrong. Try again.");
    } finally {
      setPending(false);
    }
  }

  return (
    <>
      <Card>
        <CardTitle>Approve</CardTitle>
        <p className="mt-1 text-sm text-muted">
          Check the receipt first. Approving creates the student&apos;s account, enrolment and
          instalments, records this payment as confirmed, and emails a set-password link.
        </p>
        <form onSubmit={approve} className="mt-4 grid gap-4" noValidate>
          {error && <FormMessage tone="error">{error}</FormMessage>}
          {isMock ? (
            <SelectField
              label="Mock package"
              name="mockPackage"
              defaultValue={defaults.mockPackage}
              onChange={(ev) => {
                const price = mockPrices[ev.currentTarget.value];
                if (price) setFee(formatAmount(price));
              }}
              options={Object.keys(mockPrices).map((n) => ({
                value: n,
                label: `${n} mock${n === "1" ? "" : "s"}`,
              }))}
              error={fe("mockPackage")}
            />
          ) : (
            <SelectField
              label="Payment plan"
              name="plan"
              defaultValue={defaults.plan}
              options={plansAllowed.map((n) => ({ value: String(n), label: PLAN_LABELS[n]! }))}
              error={fe("plan")}
            />
          )}
          {isMock && <input type="hidden" name="plan" value="1" />}
          <Field
            label={`Course fee (${courseCurrency})`}
            name="fee"
            inputMode="decimal"
            value={fee}
            onChange={(ev) => setFee(ev.currentTarget.value)}
            error={fe("fee")}
          />
          <div className="grid grid-cols-2 gap-3">
            <Field
              label="Discount"
              name="discountAmount"
              inputMode="decimal"
              placeholder="0"
              error={fe("discountAmount")}
            />
            <Field
              label="Discount note"
              name="discountNote"
              placeholder="Optional"
              error={fe("discountNote")}
            />
          </div>
          <fieldset className="grid gap-4 border-t border-line pt-4">
            <legend className="text-sm font-semibold">First payment</legend>
            <div className="grid grid-cols-[1fr_6.5rem] gap-3">
              <Field
                label="Amount"
                name="amount"
                inputMode="decimal"
                defaultValue={formatAmount(defaults.amount!)}
                error={fe("amount")}
              />
              <SelectField
                label="Currency"
                name="currency"
                value={currency}
                onChange={(ev) => setCurrency(ev.currentTarget.value)}
                options={PAYMENT_CURRENCIES.map((c) => ({ value: c, label: c }))}
              />
            </div>
            {currency !== "LKR" && (
              <Field
                key={currency}
                label={`Rate: 1 ${currency} in LKR`}
                name="rateToLkr"
                inputMode="decimal"
                defaultValue={rates[currency] ?? ""}
                hint={
                  rates[currency]
                    ? "Today's suggested rate. Locked on this payment once saved."
                    : "No suggested rate in Settings yet: enter the rate on the payment date."
                }
                error={fe("rateToLkr")}
              />
            )}
            <Field
              label="Payment date"
              name="paidOn"
              type="date"
              defaultValue={defaults.paidOn}
              error={fe("paidOn")}
            />
            <Field label="Method" name="method" defaultValue={defaults.method} />
            <div className="grid grid-cols-2 gap-3">
              <Field label="Bank" name="bankName" defaultValue={defaults.bankName} />
              <Field label="Receipt no." name="receiptNo" defaultValue={defaults.receiptNo} />
            </div>
          </fieldset>
          <Button type="submit" disabled={pending}>
            {pending ? <Loader2 className="animate-spin" /> : <Check />} Approve and send access
          </Button>
        </form>
      </Card>

      <Card>
        <CardTitle>Reject</CardTitle>
        <p className="mt-1 mb-3 text-sm text-muted">
          The applicant is emailed the reason and can register again.
        </p>
        <FormDialog
          trigger={
            <Button variant="outline">
              <X /> Reject…
            </Button>
          }
          title="Reject this registration?"
          description="Tell the applicant why, e.g. the receipt does not match the amount."
          submitLabel="Reject and email"
          onSubmit={async (data) => {
            const r = await rejectRegistrationAction(id, data);
            if (!r.ok) throw new Error(Object.values(r.fieldErrors ?? {})[0] ?? r.error);
            toast.success(r.message ?? "Rejected");
            router.refresh();
          }}
        >
          <TextareaField label="Reason" name="reason" rows={3} required />
        </FormDialog>
      </Card>
    </>
  );
}
