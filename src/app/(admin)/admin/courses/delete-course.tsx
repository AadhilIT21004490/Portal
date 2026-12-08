"use client";

import * as React from "react";
import { useRouter } from "next/navigation";
import { Trash2 } from "lucide-react";
import { ConfirmDialog, toast } from "@/components/kit";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { deleteCourseAction } from "./actions";

export interface DeleteImpact {
  batches: number;
  students: number;
  payments: number;
  applications: number;
}

function plural(n: number, word: string) {
  return `${n} ${word}${n === 1 ? "" : "s"}`;
}

/** "a", "a and b", "a, b and c". */
function listJoin(items: string[]) {
  return items.length < 2
    ? (items[0] ?? "")
    : `${items.slice(0, -1).join(", ")} and ${items.at(-1)}`;
}

/**
 * Delete a course and everything under it (archived, NFR-5.3). The admin types the
 * course code to confirm, because students and their payments go with it.
 */
export function DeleteCourseButton({
  courseId,
  name,
  code,
  groupWord,
  impact,
  size,
  className,
}: {
  courseId: string;
  name: string;
  code: string;
  groupWord: "batch" | "session";
  impact: DeleteImpact;
  size?: "sm";
  className?: string;
}) {
  const router = useRouter();
  const [typed, setTyped] = React.useState("");
  const matches = typed.trim().toUpperCase() === code.toUpperCase();
  const lost = [
    impact.batches && plural(impact.batches, groupWord),
    impact.students && plural(impact.students, "student enrolment"),
    impact.applications && plural(impact.applications, "pending application"),
  ].filter((s): s is string => Boolean(s));

  return (
    <ConfirmDialog
      trigger={
        <Button variant="outline" size={size} className={className}>
          <Trash2 /> Delete course
        </Button>
      }
      onOpenChange={(o) => !o && setTyped("")}
      title={`Delete ${name}?`}
      description={
        lost.length
          ? `This also removes its ${listJoin(lost)}.`
          : "It has no batches, students or applications."
      }
      confirmLabel="Delete course"
      tone="danger"
      confirmDisabled={!matches}
      onConfirm={async () => {
        const r = await deleteCourseAction(courseId, typed);
        if (!r.ok) throw new Error(r.error);
        toast.success(r.message ?? "Deleted");
        router.push("/admin");
      }}
    >
      <div className="mt-4 grid gap-3 text-sm">
        {impact.students > 0 && (
          <p className="rounded-lg bg-warning-50 px-3 py-2 text-warning">
            Its students lose this course in their portal and get no more payment reminders for it.
            {impact.payments > 0 &&
              ` Their ${plural(impact.payments, "confirmed payment")} ${impact.payments === 1 ? "leaves" : "leave"} Finance, All payments and the dashboard.`}
          </p>
        )}
        <p className="text-muted">
          The records are archived, not erased, and the audit log keeps the history.
        </p>
        <div className="grid gap-1.5">
          <Label htmlFor="delete-course-code">
            Type <span className="font-mono font-semibold text-ink">{code}</span> to confirm
          </Label>
          <Input
            id="delete-course-code"
            value={typed}
            onChange={(e) => setTyped(e.target.value)}
            autoComplete="off"
            spellCheck={false}
          />
        </div>
      </div>
    </ConfirmDialog>
  );
}
