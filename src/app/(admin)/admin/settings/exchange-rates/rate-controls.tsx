"use client";

import { Plus, Trash2 } from "lucide-react";
import { ConfirmDialog, FormDialog, toast } from "@/components/kit";
import { Button } from "@/components/ui/button";
import { Field } from "@/components/ui/field";
import { Label } from "@/components/ui/label";
import type { ActionResult } from "@/lib/action-result";
import { addRateAction, archiveRateAction } from "../actions";

function handle(r: ActionResult) {
  if (!r.ok) throw new Error(r.error);
  toast.success(r.message ?? "Saved");
}

export function AddRateButton({
  currencies,
  today,
  preset,
}: {
  currencies: string[];
  today: string;
  preset?: string;
}) {
  return (
    <FormDialog
      trigger={
        <Button size={preset ? "sm" : "md"} variant={preset ? "outline" : "primary"}>
          <Plus /> {preset ? "Update" : "Add rate"}
        </Button>
      }
      title={preset ? `New ${preset} rate` : "Add an exchange rate"}
      description="This only pre-fills new payments. Payments already saved keep their own locked rate (FR-7.3)."
      onSubmit={async (data) => handle(await addRateAction(data))}
    >
      <div className="grid gap-1.5">
        <Label htmlFor="rate-currency">Currency</Label>
        <select
          id="rate-currency"
          name="currency"
          defaultValue={preset ?? currencies[0]}
          className="h-10 rounded-lg border border-line bg-white px-3 text-sm"
        >
          {currencies.map((c) => (
            <option key={c} value={c}>
              {c}
            </option>
          ))}
        </select>
      </div>
      <Field
        label="1 unit = how many LKR"
        name="rate"
        inputMode="decimal"
        placeholder="e.g. 81.250000"
        required
        hint="Up to 6 decimal places"
      />
      <Field
        label="Effective from"
        name="effectiveFrom"
        type="date"
        defaultValue={today}
        required
      />
    </FormDialog>
  );
}

export function RemoveRateButton({ id, label }: { id: string; label: string }) {
  return (
    <ConfirmDialog
      trigger={
        <Button variant="ghost" size="icon" aria-label={`Remove ${label}`}>
          <Trash2 />
        </Button>
      }
      title={`Remove ${label}?`}
      description="Use this for a rate entered by mistake. It is archived, not deleted, and the change is logged."
      confirmLabel="Remove"
      tone="danger"
      onConfirm={async () => handle(await archiveRateAction(id))}
    />
  );
}
