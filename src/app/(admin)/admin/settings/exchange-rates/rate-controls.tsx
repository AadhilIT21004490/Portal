"use client";

import * as React from "react";
import { Loader2, Plus, RefreshCw, Trash2 } from "lucide-react";
import { ConfirmDialog, FormDialog, toast } from "@/components/kit";
import { Button } from "@/components/ui/button";
import { Field } from "@/components/ui/field";
import { Label } from "@/components/ui/label";
import type { ActionResult } from "@/lib/action-result";
import { cn } from "@/lib/cn";
import {
  addRateAction,
  archiveRateAction,
  decideHeldRateAction,
  setRateModeAction,
  updateRatesNowAction,
} from "../actions";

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
      description="This only pre-fills new payments. Payments already saved keep their own locked rate. The currency switches to Manual, so the daily update does not replace your rate."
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

/** Runs an action from a plain button, with a toast either way. */
function useAction() {
  const [pending, start] = React.useTransition();
  const run = (action: () => Promise<ActionResult>) =>
    start(async () => {
      try {
        handle(await action());
      } catch (e) {
        toast.error(e instanceof Error ? e.message : "Something went wrong");
      }
    });
  return { pending, run };
}

export function UpdateNowButton() {
  const { pending, run } = useAction();
  return (
    <Button variant="outline" disabled={pending} onClick={() => run(updateRatesNowAction)}>
      {pending ? <Loader2 className="animate-spin" /> : <RefreshCw />} Update now
    </Button>
  );
}

export function RateModeSwitch({ currency, automatic }: { currency: string; automatic: boolean }) {
  const { pending, run } = useAction();
  return (
    <button
      type="button"
      role="switch"
      aria-checked={automatic}
      aria-label={`Update ${currency} automatically`}
      disabled={pending}
      onClick={() => run(() => setRateModeAction(currency, !automatic))}
      className="inline-flex min-h-8 items-center gap-2 text-sm disabled:opacity-60"
    >
      <span
        aria-hidden
        className={cn(
          "flex h-5 w-9 items-center rounded-full p-0.5 transition-colors",
          automatic ? "bg-primary" : "bg-stone-400",
        )}
      >
        <span
          className={cn(
            "size-4 rounded-full bg-white transition-transform",
            automatic && "translate-x-4",
          )}
        />
      </span>
      {automatic ? "Automatic" : "Manual"}
    </button>
  );
}

export function HeldRateButtons({ id, currency }: { id: string; currency: string }) {
  const { pending, run } = useAction();
  return (
    <div className="flex gap-2">
      <Button
        size="sm"
        disabled={pending}
        aria-label={`Accept the new ${currency} rate`}
        onClick={() => run(() => decideHeldRateAction(id, true))}
      >
        Accept
      </Button>
      <Button
        size="sm"
        variant="outline"
        disabled={pending}
        aria-label={`Dismiss the new ${currency} rate`}
        onClick={() => run(() => decideHeldRateAction(id, false))}
      >
        Dismiss
      </Button>
    </div>
  );
}
