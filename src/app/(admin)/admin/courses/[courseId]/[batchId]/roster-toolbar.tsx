"use client";

import * as React from "react";
import { useRouter } from "next/navigation";
import { BellRing, Download, UserPlus } from "lucide-react";
import { ConfirmDialog, FormDialog, toast } from "@/components/kit";
import { Button } from "@/components/ui/button";
import { Field } from "@/components/ui/field";
import { SelectField } from "@/components/ui/select-field";
import { PLAN_LABELS } from "@/lib/courses";
import { formatAmount, formatMoney } from "@/lib/money";
import { addStudentAction, sendBalanceRemindersAction } from "@/app/(admin)/admin/students/actions";
import { StudentFields } from "@/app/(admin)/admin/students/student-fields";
import { EMPTY_STUDENT, resultMessage } from "@/app/(admin)/admin/students/student-values";

export interface RosterCourseInfo {
  courseId: string;
  batchId: string;
  batchCode: string;
  mock: boolean;
  currency: string;
  fee: string;
  defaultPlan: number;
  plansAllowed: number[];
  mockPrices: Record<string, string>;
}

/** Add student, export and balance reminders for a batch or session (FR-4.1, FR-4.2, FR-4.6). */
export function RosterToolbar({ info, hasRows }: { info: RosterCourseInfo; hasRows: boolean }) {
  const router = useRouter();
  const [pkg, setPkg] = React.useState("1");
  const [fee, setFee] = React.useState(pretty(info.mock ? (info.mockPrices["1"] ?? "") : info.fee));
  const exportBase = `/api/exports/batch/${info.batchId}`;

  return (
    <>
      <FormDialog
        trigger={
          <Button>
            <UserPlus /> Add {info.mock ? "candidate" : "student"}
          </Button>
        }
        title={`Add to ${info.batchCode}`}
        description="Creates the account and emails sign-in details. Record any payment afterwards."
        submitLabel="Add and send sign-in"
        onSubmit={async (data) => {
          const r = await addStudentAction(info.courseId, info.batchId, data);
          if (!r.ok) throw new Error(resultMessage(r));
          toast.success(r.message ?? "Added");
          router.refresh();
        }}
      >
        <StudentFields values={EMPTY_STUDENT} mock={info.mock} />
        <div className="grid gap-4 border-t border-line pt-4 tab:grid-cols-2">
          {info.mock ? (
            <SelectField
              label="Mock package"
              name="mockPackage"
              value={pkg}
              onChange={(e) => {
                setPkg(e.target.value);
                setFee(pretty(info.mockPrices[e.target.value] ?? ""));
              }}
              options={["1", "2", "3"].map((n) => ({
                value: n,
                label: `${n} mock${n === "1" ? "" : "s"}${info.mockPrices[n] ? ` · ${formatMoney(info.mockPrices[n], info.currency)}` : ""}`,
              }))}
            />
          ) : (
            <SelectField
              label="Payment plan"
              name="plan"
              defaultValue={String(info.defaultPlan)}
              options={info.plansAllowed.map((n) => ({ value: String(n), label: PLAN_LABELS[n]! }))}
            />
          )}
          {info.mock && <input type="hidden" name="plan" value="1" />}
          <Field
            label={`Fee (${info.currency})`}
            name="fee"
            inputMode="decimal"
            value={fee}
            onChange={(e) => setFee(e.target.value)}
            required
          />
          <Field
            label={`Discount (${info.currency})`}
            name="discountAmount"
            inputMode="decimal"
            defaultValue=""
          />
          <Field label="Discount note" name="discountNote" placeholder="e.g. Early bird" />
        </div>
      </FormDialog>

      <Button variant="outline" asChild>
        <a href={`${exportBase}?format=xlsx`} download>
          <Download /> Excel
        </a>
      </Button>
      <Button variant="outline" asChild>
        <a href={`${exportBase}?format=csv`} download>
          <Download /> CSV
        </a>
      </Button>

      {hasRows && (
        <ConfirmDialog
          trigger={
            <Button variant="outline">
              <BellRing /> Balance reminder
            </Button>
          }
          title="Email balance reminders?"
          description={`Emails every active ${info.mock ? "candidate" : "student"} in ${info.batchCode} who still owes money, with their balance.`}
          confirmLabel="Send emails"
          onConfirm={async () => {
            const r = await sendBalanceRemindersAction(info.batchId);
            if (!r.ok) throw new Error(r.error);
            toast.success(r.message ?? "Sent");
          }}
        />
      )}
    </>
  );
}

/** Stored amounts like "85000.00" shown as "85,000.00" in the prefilled fee. */
function pretty(v: string) {
  return v ? formatAmount(v) : "";
}
