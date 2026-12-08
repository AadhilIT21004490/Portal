"use client";

import * as React from "react";
import { useRouter } from "next/navigation";
import * as Menu from "@radix-ui/react-dropdown-menu";
import {
  Archive,
  Check,
  FileUp,
  MoreHorizontal,
  Pencil,
  Plus,
  RotateCcw,
  Scale,
  X,
} from "lucide-react";
import { FormDialog, toast } from "@/components/kit";
import { FileUploader } from "@/components/upload/file-uploader";
import { Button } from "@/components/ui/button";
import { Checkbox } from "@/components/ui/checkbox";
import { Dialog, DialogContent, DialogDescription, DialogTitle } from "@/components/ui/dialog";
import { Field } from "@/components/ui/field";
import { SelectField } from "@/components/ui/select-field";
import { TextareaField } from "@/components/ui/textarea-field";
import type { ActionResult } from "@/lib/action-result";
import { PLAN_LABELS } from "@/lib/courses";
import { PAYMENT_CURRENCIES } from "@/lib/currency";
import { formatAmount } from "@/lib/money";
import { PAYMENT_METHODS } from "@/lib/registration";
import {
  archivePaymentAction,
  confirmPaymentAction,
  overrideRateAction,
  recordPaymentAction,
  recordRefundAction,
  rejectPaymentAction,
  updateDueDatesAction,
  updateFeePlanAction,
  updatePaymentDetailsAction,
} from "./actions";

/** Plain values the server pages pass in. */
export interface EnrolmentRef {
  id: string;
  /** "Nimal Perera · QSP B12" */
  label: string;
  currency: string;
  instalments: { number: number; label: string; dueDate: string }[];
}

export interface PaymentRef {
  id: string;
  status: "pending" | "confirmed" | "rejected";
  amount: string;
  currency: string;
  rateToLkr: string;
  instalmentNo: number | null;
  paidOn: string;
  method: string;
  bankName: string;
  receiptNo: string;
  receiptCount: number;
}

/** Suggested rates to LKR from Settings, by currency. */
export type Rates = Record<string, string | null>;

function check(r: ActionResult) {
  if (!r.ok) {
    const fields = Object.values(r.fieldErrors ?? {});
    throw new Error(fields.length ? fields.join(" · ") : r.error);
  }
  toast.success(r.message ?? "Saved");
}

const methodOptions = [
  { value: "", label: "Not given" },
  ...PAYMENT_METHODS.map((m) => ({ value: m, label: m })),
];

/** Amount, currency and (for non-LKR) the rate, prefilled from Settings (FR-7.3). */
export function MoneyFields({
  rates,
  defaultCurrency,
  amountLabel,
}: {
  rates: Rates;
  defaultCurrency: string;
  amountLabel: string;
}) {
  const [currency, setCurrency] = React.useState(defaultCurrency);
  return (
    <div className="grid gap-4 tab:grid-cols-3">
      <Field label={amountLabel} name="amount" inputMode="decimal" required />
      <SelectField
        label="Currency"
        name="currency"
        value={currency}
        onChange={(e) => setCurrency(e.target.value)}
        options={PAYMENT_CURRENCIES.map((c) => ({ value: c, label: c }))}
      />
      {currency === "LKR" ? (
        <div className="hidden tab:block" />
      ) : (
        <Field
          key={currency}
          label={`1 ${currency} in LKR`}
          name="rateToLkr"
          inputMode="decimal"
          defaultValue={rates[currency] ?? ""}
          required
          hint={
            rates[currency] ? "From Settings; locked once saved" : "No rate in Settings: enter it"
          }
        />
      )}
    </div>
  );
}

function InstalmentSelect({
  enrolment,
  defaultValue,
}: {
  enrolment: EnrolmentRef;
  defaultValue?: string;
}) {
  return (
    <SelectField
      label="Towards"
      name="instalmentNo"
      defaultValue={defaultValue ?? ""}
      options={[
        { value: "", label: "The fee (fills instalments in order)" },
        ...enrolment.instalments.map((i) => ({ value: String(i.number), label: i.label })),
      ]}
      hint="Payments always fill the earliest unpaid instalment first"
    />
  );
}

/** FR-7.2: record a payment, then attach its receipts. */
export function RecordPaymentDialog({
  enrolment,
  rates,
  today,
  trigger,
}: {
  enrolment: EnrolmentRef;
  rates: Rates;
  today: string;
  trigger?: React.ReactNode;
}) {
  const router = useRouter();
  const [open, setOpen] = React.useState(false);
  const [paymentId, setPaymentId] = React.useState<string | null>(null);
  return (
    <>
      <FormDialog
        trigger={
          trigger ?? (
            <Button size="sm">
              <Plus /> Record payment
            </Button>
          )
        }
        open={open}
        onOpenChange={setOpen}
        title="Record a payment"
        description={`${enrolment.label}. Saved as confirmed; its rate is locked.`}
        submitLabel="Save payment"
        onSubmit={async (data) => {
          const r = await recordPaymentAction(enrolment.id, data);
          check(r);
          router.refresh();
          if (r.paymentId) setPaymentId(r.paymentId);
        }}
      >
        <InstalmentSelect enrolment={enrolment} />
        <MoneyFields rates={rates} defaultCurrency={enrolment.currency} amountLabel="Amount paid" />
        <div className="grid gap-4 tab:grid-cols-2">
          <Field label="Payment date" name="paidOn" type="date" defaultValue={today} required />
          <SelectField
            label="Method"
            name="method"
            defaultValue="Bank transfer"
            options={methodOptions}
          />
          <Field label="Bank" name="bankName" />
          <Field label="Receipt or reference no." name="receiptNo" />
        </div>
      </FormDialog>
      <ReceiptsDialog
        paymentId={paymentId}
        existing={0}
        onClose={() => {
          setPaymentId(null);
          router.refresh();
        }}
        title="Attach the receipt"
        description="Optional. You can also attach it later from the payment history."
      />
    </>
  );
}

function ReceiptsDialog({
  paymentId,
  existing,
  onClose,
  title,
  description,
}: {
  paymentId: string | null;
  existing: number;
  onClose: () => void;
  title: string;
  description?: string;
}) {
  return (
    <Dialog open={!!paymentId} onOpenChange={(o) => !o && onClose()}>
      <DialogContent>
        <DialogTitle>{title}</DialogTitle>
        {description && <DialogDescription className="mt-1">{description}</DialogDescription>}
        <div className="mt-4">
          {paymentId && (
            <FileUploader
              ownerType="payment_receipt"
              ownerId={paymentId}
              kind="receipt"
              maxFiles={3}
              existingCount={existing}
              onUploaded={() => {
                toast.success("Receipt attached");
              }}
            />
          )}
        </div>
        <div className="mt-5 flex justify-end">
          <Button onClick={onClose}>Done</Button>
        </div>
      </DialogContent>
    </Dialog>
  );
}

/** FR-4.5: record a refund; optionally withdraw the student. */
export function RefundDialog({
  enrolment,
  rates,
  today,
}: {
  enrolment: EnrolmentRef;
  rates: Rates;
  today: string;
}) {
  const router = useRouter();
  return (
    <FormDialog
      trigger={
        <Button size="sm" variant="outline">
          <RotateCcw /> Refund
        </Button>
      }
      title="Record a refund"
      description={`${enrolment.label}. Deducted from the paid total and from income.`}
      submitLabel="Save refund"
      onSubmit={async (data) => {
        check(await recordRefundAction(enrolment.id, data));
        router.refresh();
      }}
    >
      <MoneyFields
        rates={rates}
        defaultCurrency={enrolment.currency}
        amountLabel="Amount refunded"
      />
      <div className="grid gap-4 tab:grid-cols-2">
        <Field label="Refund date" name="refundedOn" type="date" defaultValue={today} required />
        <SelectField
          label="Method"
          name="method"
          defaultValue="Bank transfer"
          options={methodOptions}
        />
      </div>
      <TextareaField label="Reason" name="reason" rows={2} required />
      <Checkbox name="withdraw" label="The student has left this course (withdraw the enrolment)" />
    </FormDialog>
  );
}

/** FR-7.1, FR-7.4: change fee, discount or plan; instalments are re-split. */
export function FeePlanDialog({
  enrolmentId,
  values,
  plansAllowed,
  mock,
}: {
  enrolmentId: string;
  values: {
    fee: string;
    discountAmount: string;
    discountNote: string;
    plan: number;
    currency: string;
  };
  plansAllowed: number[];
  mock: boolean;
}) {
  const router = useRouter();
  return (
    <FormDialog
      trigger={
        <Button size="sm" variant="outline">
          <Pencil /> Fee & plan
        </Button>
      }
      title="Fee, discount and plan"
      description="Instalments are worked out again. Payments already made stay and fill them in order."
      onSubmit={async (data) => {
        check(await updateFeePlanAction(enrolmentId, data));
        router.refresh();
      }}
    >
      <div className="grid gap-4 tab:grid-cols-2">
        <Field
          label={`Fee (${values.currency})`}
          name="fee"
          inputMode="decimal"
          defaultValue={formatAmount(values.fee)}
          required
        />
        {mock ? (
          <input type="hidden" name="plan" value="1" />
        ) : (
          <SelectField
            label="Payment plan"
            name="plan"
            defaultValue={String(values.plan)}
            options={plansAllowed.map((n) => ({ value: String(n), label: PLAN_LABELS[n]! }))}
          />
        )}
        <Field
          label={`Discount (${values.currency})`}
          name="discountAmount"
          inputMode="decimal"
          defaultValue={values.discountAmount === "0.00" ? "" : formatAmount(values.discountAmount)}
        />
        <Field label="Discount note" name="discountNote" defaultValue={values.discountNote} />
      </div>
    </FormDialog>
  );
}

/** O-5: this student's own due dates. */
export function DueDatesDialog({ enrolment }: { enrolment: EnrolmentRef }) {
  const router = useRouter();
  return (
    <FormDialog
      trigger={
        <Button size="sm" variant="outline">
          <Pencil /> Due dates
        </Button>
      }
      title="Due dates"
      description="For this student only. Batch defaults no longer change these dates."
      onSubmit={async (data) => {
        check(await updateDueDatesAction(enrolment.id, data));
        router.refresh();
      }}
    >
      <div className="grid gap-4 tab:grid-cols-3">
        {enrolment.instalments.map((i) => (
          <Field
            key={i.number}
            label={i.label}
            name={`due${i.number}`}
            type="date"
            defaultValue={i.dueDate}
          />
        ))}
      </div>
    </FormDialog>
  );
}

type PaymentDialog = "confirm" | "reject" | "edit" | "override" | "receipts" | "archive" | null;

/** Actions on one payment: check a pending upload, edit details, override the rate, receipts, archive. */
export function PaymentActions({
  payment,
  enrolment,
  rates,
}: {
  payment: PaymentRef;
  enrolment: EnrolmentRef;
  rates: Rates;
}) {
  const router = useRouter();
  const [dialog, setDialog] = React.useState<PaymentDialog>(null);
  const close = (o: boolean) => !o && setDialog(null);
  const done = () => router.refresh();
  const pending = payment.status === "pending";
  const foreign = payment.currency !== "LKR";
  const item =
    "flex w-full cursor-pointer items-center gap-2 rounded-lg px-3 py-2 outline-none data-highlighted:bg-primary-50";

  return (
    <>
      {pending && (
        <span className="mr-1 inline-flex gap-1">
          <Button size="sm" onClick={() => setDialog("confirm")}>
            <Check /> Confirm
          </Button>
          <Button size="sm" variant="outline" onClick={() => setDialog("reject")}>
            <X /> Reject
          </Button>
        </span>
      )}
      <Menu.Root>
        <Menu.Trigger asChild>
          <Button size="sm" variant="ghost" aria-label="More actions for this payment">
            <MoreHorizontal />
          </Button>
        </Menu.Trigger>
        <Menu.Portal>
          <Menu.Content
            align="end"
            sideOffset={6}
            className="z-50 min-w-48 rounded-xl border border-line bg-white p-1 text-sm shadow-lg"
          >
            <Menu.Item className={item} onSelect={() => setDialog("edit")}>
              <Pencil className="size-4 text-primary-400" aria-hidden /> Edit details
            </Menu.Item>
            <Menu.Item className={item} onSelect={() => setDialog("receipts")}>
              <FileUp className="size-4 text-primary-400" aria-hidden /> Attach receipt
            </Menu.Item>
            {payment.status === "confirmed" && foreign && (
              <Menu.Item className={item} onSelect={() => setDialog("override")}>
                <Scale className="size-4 text-primary-400" aria-hidden /> Override rate
              </Menu.Item>
            )}
            <Menu.Separator className="my-1 h-px bg-line" />
            <Menu.Item className={item} onSelect={() => setDialog("archive")}>
              <Archive className="size-4 text-danger" aria-hidden /> Archive (entered by mistake)
            </Menu.Item>
          </Menu.Content>
        </Menu.Portal>
      </Menu.Root>

      <FormDialog
        open={dialog === "confirm"}
        onOpenChange={close}
        title="Confirm this payment?"
        description={`${payment.currency} ${formatAmount(payment.amount)} from ${enrolment.label}. It then counts as paid and its rate is locked.`}
        submitLabel="Confirm payment"
        onSubmit={async (data) => {
          check(await confirmPaymentAction(payment.id, data));
          done();
        }}
      >
        {foreign && (
          <Field
            label={`1 ${payment.currency} in LKR`}
            name="rateToLkr"
            inputMode="decimal"
            defaultValue={rates[payment.currency] ?? payment.rateToLkr}
            hint="Rate on the payment date; locked once confirmed"
          />
        )}
        <TextareaField label="Note (optional)" name="note" rows={2} />
      </FormDialog>

      <FormDialog
        open={dialog === "reject"}
        onOpenChange={close}
        title="Reject this payment?"
        description="It will not count as paid. The student sees your note and can upload again."
        submitLabel="Reject and tell the student"
        onSubmit={async (data) => {
          check(await rejectPaymentAction(payment.id, data));
          done();
        }}
      >
        <TextareaField label="Note for the student" name="note" rows={3} required />
      </FormDialog>

      <FormDialog
        open={dialog === "edit"}
        onOpenChange={close}
        title="Edit payment details"
        description="Amounts and rates stay as they are. Changes are logged."
        onSubmit={async (data) => {
          check(await updatePaymentDetailsAction(payment.id, data));
          done();
        }}
      >
        <InstalmentSelect
          enrolment={enrolment}
          defaultValue={payment.instalmentNo ? String(payment.instalmentNo) : ""}
        />
        <div className="grid gap-4 tab:grid-cols-2">
          <Field
            label="Payment date"
            name="paidOn"
            type="date"
            defaultValue={payment.paidOn}
            required
          />
          <SelectField
            label="Method"
            name="method"
            defaultValue={payment.method}
            options={
              payment.method && !PAYMENT_METHODS.includes(payment.method as never)
                ? [...methodOptions, { value: payment.method, label: payment.method }]
                : methodOptions
            }
          />
          <Field label="Bank" name="bankName" defaultValue={payment.bankName} />
          <Field
            label="Receipt or reference no."
            name="receiptNo"
            defaultValue={payment.receiptNo}
          />
        </div>
      </FormDialog>

      <FormDialog
        open={dialog === "override"}
        onOpenChange={close}
        title="Override the locked rate"
        description={`Currently 1 ${payment.currency} = ${payment.rateToLkr} LKR. Only for a rate entered wrongly; the change and your reason are logged.`}
        submitLabel="Override rate"
        onSubmit={async (data) => {
          check(await overrideRateAction(payment.id, data));
          done();
        }}
      >
        <Field
          label={`New rate: 1 ${payment.currency} in LKR`}
          name="rateToLkr"
          inputMode="decimal"
          required
        />
        <TextareaField label="Reason" name="reason" rows={2} required />
      </FormDialog>

      <FormDialog
        open={dialog === "archive"}
        onOpenChange={close}
        title="Archive this payment?"
        description="For a payment entered by mistake. It stops counting as paid; it is kept in the audit log."
        submitLabel="Archive payment"
        onSubmit={async (data) => {
          check(await archivePaymentAction(payment.id, data));
          done();
        }}
      >
        <TextareaField label="Reason" name="reason" rows={2} required />
      </FormDialog>

      <ReceiptsDialog
        paymentId={dialog === "receipts" ? payment.id : null}
        existing={payment.receiptCount}
        onClose={() => {
          setDialog(null);
          done();
        }}
        title="Attach receipts"
        description={`Up to 3 files. ${payment.receiptCount} attached so far.`}
      />
    </>
  );
}
