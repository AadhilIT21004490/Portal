"use client";

import * as React from "react";
import { useRouter } from "next/navigation";
import { FormDialog, toast } from "@/components/kit";
import { Checkbox } from "@/components/ui/checkbox";
import { Field } from "@/components/ui/field";
import { SelectField } from "@/components/ui/select-field";
import {
  BATCH_STATUS_LABELS,
  BATCH_STATUSES,
  groupWord,
  PLAN_LABELS,
  WEEKDAYS,
} from "@/lib/courses";
import { formatAmount } from "@/lib/money";
import type { ActionResult } from "@/lib/action-result";
import type { BatchCourseInfo, BatchValues } from "./form-values";

export type { BatchCourseInfo, BatchValues } from "./form-values";

/** Field errors are listed in the dialog's message, which FormDialog shows above the buttons. */
function handle(result: ActionResult) {
  if (!result.ok) {
    const fields = Object.values(result.fieldErrors ?? {});
    throw new Error(fields.length ? fields.join(" · ") : result.error);
  }
  toast.success(result.message ?? "Saved");
}

/** Create or edit a batch or session (FR-3.3). */
export function BatchDialog({
  course,
  values,
  title,
  submitLabel,
  action,
  trigger,
  open,
  onOpenChange,
}: {
  course: BatchCourseInfo;
  values: BatchValues;
  title: string;
  submitLabel?: string;
  action: (form: FormData) => Promise<ActionResult>;
  trigger?: React.ReactNode;
  open?: boolean;
  onOpenChange?: (open: boolean) => void;
}) {
  const router = useRouter();
  const isBatch = course.grouping === "batch";
  const word = groupWord(course.grouping);
  return (
    <FormDialog
      trigger={trigger}
      open={open}
      onOpenChange={onOpenChange}
      title={title}
      submitLabel={submitLabel}
      onSubmit={async (data) => {
        handle(await action(data));
        router.refresh();
      }}
    >
      <div className="grid gap-4 tab:grid-cols-2">
        <Field
          label={`${word === "batch" ? "Batch" : "Session"} code`}
          name="code"
          defaultValue={values.code}
          required
          hint={isBatch ? "e.g. B12" : "e.g. Nov 2026 APC"}
        />
        <SelectField
          label="Status"
          name="status"
          defaultValue={values.status}
          options={BATCH_STATUSES.map((s) => ({ value: s, label: BATCH_STATUS_LABELS[s] }))}
        />
        <Field label="Start date" name="startDate" type="date" defaultValue={values.startDate} />
        <Field label="End date" name="endDate" type="date" defaultValue={values.endDate} />
      </div>

      {isBatch && (
        <>
          <fieldset>
            <legend className="mb-2 text-sm font-medium">Class days</legend>
            <div className="flex flex-wrap gap-x-4 gap-y-2">
              {WEEKDAYS.map((d) => (
                <Checkbox
                  key={d}
                  name="classDays"
                  value={d}
                  defaultChecked={values.classDays.includes(d)}
                  label={d}
                />
              ))}
            </div>
          </fieldset>
          <div className="grid gap-4 tab:grid-cols-3">
            <Field
              label="Class starts"
              name="classStartTime"
              type="time"
              defaultValue={values.classStartTime}
              hint="Sri Lanka time"
            />
            <Field
              label="Class ends"
              name="classEndTime"
              type="time"
              defaultValue={values.classEndTime}
            />
            <Field
              label="Total classes"
              name="totalClasses"
              inputMode="numeric"
              defaultValue={values.totalClasses}
              hint={
                course.syllabusCount
                  ? `Syllabus has ${course.syllabusCount}`
                  : "Add a syllabus to pre-fill"
              }
            />
          </div>
          <div className="grid gap-4 tab:grid-cols-2">
            <Field
              label={`Course fee (${course.currency})`}
              name="fee"
              inputMode="decimal"
              defaultValue={values.fee ? formatAmount(values.fee) : ""}
              hint="New enrolments start with this fee"
            />
            <SelectField
              label="Default payment plan"
              name="defaultPlan"
              defaultValue={values.defaultPlan}
              options={course.plansAllowed.map((n) => ({
                value: String(n),
                label: PLAN_LABELS[n]!,
              }))}
            />
          </div>
        </>
      )}

      <fieldset className="grid gap-2">
        <legend className="text-sm font-medium">
          {isBatch ? "Payment due dates" : "Payment due date"}
        </legend>
        <p className="text-xs text-muted">
          New students get these dates. Changing them moves students still on the old dates; dates
          you set for one student stay.
        </p>
        <div className={isBatch ? "grid gap-4 tab:grid-cols-3" : "grid gap-4 tab:grid-cols-2"}>
          <Field
            label={isBatch ? "1st payment" : "Due"}
            name="firstDueDate"
            type="date"
            defaultValue={values.firstDueDate}
          />
          {isBatch && (
            <>
              <Field
                label="2nd payment"
                name="secondDueDate"
                type="date"
                defaultValue={values.secondDueDate}
                hint="3-payment plan only"
              />
              <Field
                label="Final payment"
                name="finalDueDate"
                type="date"
                defaultValue={values.finalDueDate}
              />
            </>
          )}
        </div>
      </fieldset>

      <Field
        label="WhatsApp group link (optional)"
        name="whatsappGroupUrl"
        type="url"
        defaultValue={values.whatsappGroupUrl}
        placeholder="https://chat.whatsapp.com/…"
      />
    </FormDialog>
  );
}
