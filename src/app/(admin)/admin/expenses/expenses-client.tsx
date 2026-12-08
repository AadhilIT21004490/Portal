"use client";

import * as React from "react";
import { useRouter } from "next/navigation";
import { Paperclip, Pencil, Plus, Trash2 } from "lucide-react";
import { ConfirmDialog, FileChip, FormDialog, toast } from "@/components/kit";
import { Button } from "@/components/ui/button";
import { Dialog, DialogContent, DialogDescription, DialogTitle } from "@/components/ui/dialog";
import { Field } from "@/components/ui/field";
import { SelectField } from "@/components/ui/select-field";
import { TextareaField } from "@/components/ui/textarea-field";
import { FileUploader } from "@/components/upload/file-uploader";
import type { ActionResult } from "@/lib/action-result";
import { EXPENSE_CATEGORIES, EXPENSE_METHODS } from "@/lib/finance";
import { MoneyFields, type Rates } from "../payments/payment-dialogs";
import {
  archiveExpenseAction,
  archiveExpenseReceiptAction,
  createExpenseAction,
  expenseFilesChangedAction,
  updateExpenseAction,
} from "./actions";

/** Expense dialogs (FR-8.1). */

export interface CourseOption {
  value: string;
  label: string;
}

export interface ExpenseView {
  id: string;
  label: string;
  date: string;
  category: string;
  description: string;
  courseId: string | null;
  method: string | null;
  note: string | null;
  receipts: { id: string; name: string; size: number | null }[];
}

function check(r: ActionResult) {
  if (!r.ok) {
    const fields = Object.values(r.fieldErrors ?? {});
    throw new Error(fields.length ? fields.join(" · ") : r.error);
  }
  toast.success(r.message ?? "Saved");
}

const categoryOptions = [
  { value: "", label: "Choose…" },
  ...EXPENSE_CATEGORIES.map((c) => ({ value: c, label: c })),
];
const methodOptions = [
  { value: "", label: "Not given" },
  ...EXPENSE_METHODS.map((m) => ({ value: m, label: m })),
];

function DetailFields({
  courses,
  values,
  today,
}: {
  courses: CourseOption[];
  values?: ExpenseView;
  today: string;
}) {
  const methods =
    values?.method && !EXPENSE_METHODS.includes(values.method as never)
      ? [...methodOptions, { value: values.method, label: values.method }]
      : methodOptions;
  return (
    <>
      <div className="grid gap-4 tab:grid-cols-2">
        <Field label="Date" name="date" type="date" defaultValue={values?.date ?? today} required />
        <SelectField
          label="Category"
          name="category"
          defaultValue={values?.category ?? ""}
          options={categoryOptions}
          required
        />
      </div>
      <Field
        label="Description"
        name="description"
        defaultValue={values?.description ?? ""}
        placeholder="e.g. Facebook ads for QSP B14"
        required
      />
      <div className="grid gap-4 tab:grid-cols-2">
        <SelectField
          label="Course"
          name="courseId"
          defaultValue={values?.courseId ?? "general"}
          options={[{ value: "general", label: "General (no course)" }, ...courses]}
        />
        <SelectField
          label="Paid by"
          name="method"
          defaultValue={values?.method ?? ""}
          options={methods}
        />
      </div>
      <TextareaField label="Note" name="note" rows={2} defaultValue={values?.note ?? ""} />
    </>
  );
}

function ReceiptsDialog({
  expense,
  open,
  onOpenChange,
}: {
  expense: { id: string; label: string; receipts: ExpenseView["receipts"] } | null;
  open: boolean;
  onOpenChange: (o: boolean) => void;
}) {
  const router = useRouter();
  const [count, setCount] = React.useState(expense?.receipts.length ?? 0);
  React.useEffect(() => setCount(expense?.receipts.length ?? 0), [expense]);
  return (
    <Dialog open={open} onOpenChange={onOpenChange}>
      <DialogContent>
        <DialogTitle>Receipts</DialogTitle>
        <DialogDescription className="mt-1">
          {expense?.label}. Up to 5 files: PDF, JPG or PNG, 10 MB each.
        </DialogDescription>
        {expense && (
          <div className="mt-4 grid gap-3">
            {expense.receipts.length > 0 && (
              <ul className="flex flex-wrap gap-2" aria-label="Receipts">
                {expense.receipts.map((f) => (
                  <li key={f.id}>
                    <FileChip
                      name={f.name}
                      size={f.size ?? undefined}
                      href={`/api/files/${f.id}`}
                      onRemove={async () => {
                        const r = await archiveExpenseReceiptAction(expense.id, f.id);
                        if (!r.ok) return toast.error(r.error);
                        toast.success("Receipt removed");
                        router.refresh();
                      }}
                    />
                  </li>
                ))}
              </ul>
            )}
            {count < 5 && (
              <FileUploader
                ownerType="expense_receipt"
                ownerId={expense.id}
                kind="receipt"
                maxFiles={5}
                existingCount={count}
                label="Add a receipt or invoice"
                onUploaded={async () => {
                  setCount((c) => c + 1);
                  toast.success("Receipt attached");
                  await expenseFilesChangedAction();
                  router.refresh();
                }}
              />
            )}
          </div>
        )}
        <div className="mt-5 flex justify-end">
          <Button onClick={() => onOpenChange(false)}>Done</Button>
        </div>
      </DialogContent>
    </Dialog>
  );
}

/** FR-8.1: record an expense, then attach its receipts. */
export function AddExpenseButton({
  rates,
  today,
  courses,
}: {
  rates: Rates;
  today: string;
  courses: CourseOption[];
}) {
  const router = useRouter();
  const [saved, setSaved] = React.useState<{ id: string; label: string } | null>(null);
  return (
    <>
      <FormDialog
        trigger={
          <Button>
            <Plus /> Add expense
          </Button>
        }
        title="Add an expense"
        description="The rate to LKR is locked once saved. Attach receipts next."
        submitLabel="Save expense"
        onSubmit={async (data) => {
          const r = await createExpenseAction(data);
          check(r);
          if (r.ok && r.expenseId)
            setSaved({ id: r.expenseId, label: String(data.get("description") ?? "") });
          router.refresh();
        }}
      >
        <DetailFields courses={courses} today={today} />
        <MoneyFields rates={rates} defaultCurrency="LKR" amountLabel="Amount" />
      </FormDialog>
      <ReceiptsDialog
        expense={saved && { ...saved, receipts: [] }}
        open={!!saved}
        onOpenChange={(o) => !o && setSaved(null)}
      />
    </>
  );
}

/** Receipts, edit (not the money) and remove for one expense. */
export function ExpenseActions({
  expense,
  courses,
  today,
}: {
  expense: ExpenseView;
  courses: CourseOption[];
  today: string;
}) {
  const router = useRouter();
  const [dialog, setDialog] = React.useState<"receipts" | "edit" | "remove" | null>(null);
  return (
    <span className="inline-flex gap-1">
      <Button variant="ghost" size="sm" onClick={() => setDialog("receipts")}>
        <Paperclip /> {expense.receipts.length}
        <span className="sr-only"> receipts for {expense.label}</span>
      </Button>
      <Button
        variant="ghost"
        size="icon"
        aria-label={`Edit ${expense.label}`}
        onClick={() => setDialog("edit")}
      >
        <Pencil />
      </Button>
      <Button
        variant="ghost"
        size="icon"
        aria-label={`Remove ${expense.label}`}
        onClick={() => setDialog("remove")}
      >
        <Trash2 />
      </Button>
      <ReceiptsDialog
        expense={expense}
        open={dialog === "receipts"}
        onOpenChange={(o) => setDialog(o ? "receipts" : null)}
      />
      <FormDialog
        open={dialog === "edit"}
        onOpenChange={(o) => setDialog(o ? "edit" : null)}
        title="Edit expense"
        description="The amount, currency and rate are locked. To change them, remove this expense and add it again."
        onSubmit={async (data) => {
          check(await updateExpenseAction(expense.id, data));
          router.refresh();
        }}
      >
        <DetailFields courses={courses} values={expense} today={today} />
      </FormDialog>
      <ConfirmDialog
        open={dialog === "remove"}
        onOpenChange={(o) => setDialog(o ? "remove" : null)}
        title={`Remove “${expense.label}”?`}
        description="It is archived with its receipts and no longer counts in finance."
        confirmLabel="Remove"
        tone="danger"
        onConfirm={async () => {
          check(await archiveExpenseAction(expense.id));
          router.refresh();
        }}
      />
    </span>
  );
}
