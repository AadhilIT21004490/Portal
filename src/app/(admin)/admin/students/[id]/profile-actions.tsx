"use client";

import * as React from "react";
import { useRouter } from "next/navigation";
import { ArrowRightLeft, KeyRound, Pencil, UserCheck, UserX } from "lucide-react";
import { ConfirmDialog, FormDialog, toast } from "@/components/kit";
import { Button } from "@/components/ui/button";
import { SelectField } from "@/components/ui/select-field";
import {
  moveEnrolmentAction,
  resendAccessAction,
  setStudentActiveAction,
  updateStudentAction,
} from "../actions";
import { StudentFields } from "../student-fields";
import { resultMessage, type StudentDetailsValues } from "../student-values";

/** Edit, resend sign-in, deactivate / reactivate (FR-4.2). */
export function ProfileActions({
  studentId,
  values,
  mock,
  active,
}: {
  studentId: string;
  values: StudentDetailsValues;
  mock: boolean;
  active: boolean;
}) {
  const router = useRouter();
  return (
    <>
      <FormDialog
        trigger={
          <Button variant="outline">
            <Pencil /> Edit details
          </Button>
        }
        title={`Edit ${values.fullName}`}
        description="A new email also becomes the sign-in username."
        onSubmit={async (data) => {
          const r = await updateStudentAction(studentId, data);
          if (!r.ok) throw new Error(resultMessage(r));
          toast.success(r.message ?? "Saved");
          router.refresh();
        }}
      >
        <StudentFields values={values} mock={mock} />
      </FormDialog>
      {active && (
        <ConfirmDialog
          trigger={
            <Button variant="outline">
              <KeyRound /> Resend sign-in
            </Button>
          }
          title="Email sign-in details again?"
          description="Sends a fresh link to set a password. Any older link stops working."
          confirmLabel="Send email"
          onConfirm={async () => {
            const r = await resendAccessAction(studentId);
            if (!r.ok) throw new Error(r.error);
            toast.success(r.message ?? "Sent");
          }}
        />
      )}
      <ConfirmDialog
        trigger={
          <Button variant={active ? "ghost" : "outline"}>
            {active ? <UserX /> : <UserCheck />} {active ? "Deactivate" : "Reactivate"}
          </Button>
        }
        title={active ? `Deactivate ${values.fullName}?` : `Reactivate ${values.fullName}?`}
        description={
          active
            ? "They are signed out everywhere and cannot sign in. Their enrolments, payments and history stay."
            : "They can sign in again with their existing password."
        }
        confirmLabel={active ? "Deactivate" : "Reactivate"}
        tone={active ? "danger" : "primary"}
        onConfirm={async () => {
          const r = await setStudentActiveAction(studentId, !active);
          if (!r.ok) throw new Error(r.error);
          toast.success(r.message ?? "Saved");
          router.refresh();
        }}
      />
    </>
  );
}

/** Move one enrolment to another batch of the same course (FR-4.2). */
export function MoveEnrolment({
  enrolmentId,
  current,
  options,
  word,
}: {
  enrolmentId: string;
  current: string;
  options: { value: string; label: string }[];
  word: string;
}) {
  const router = useRouter();
  if (!options.length) return null;
  return (
    <FormDialog
      trigger={
        <Button variant="outline" size="sm">
          <ArrowRightLeft /> Move {word}
        </Button>
      }
      title={`Move from ${current}`}
      description="The fee, balance due and payments move with the student."
      submitLabel="Move"
      onSubmit={async (data) => {
        const r = await moveEnrolmentAction(enrolmentId, data);
        if (!r.ok) throw new Error(r.error);
        toast.success(r.message ?? "Moved");
        router.refresh();
      }}
    >
      <SelectField label={`New ${word}`} name="batchId" options={options} />
    </FormDialog>
  );
}
