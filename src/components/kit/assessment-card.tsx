import * as React from "react";
import { CalendarDays } from "lucide-react";
import { formatDate } from "@/lib/dates";
import { StatusTag } from "./status-tag";

export type AssessmentStatus = "Not submitted" | "Submitted" | "Marked" | "Overdue";

/** One Advanced QS'ing module assessment (FR-11.1, FR-11.2, FR-15.9). */
export function AssessmentCard({
  moduleNo,
  title,
  dueDate,
  totalMarks,
  status,
  mark,
  late,
  children,
}: {
  moduleNo: number;
  title: string;
  dueDate?: Date | string;
  totalMarks: number;
  status: AssessmentStatus;
  mark?: number;
  late?: boolean;
  children?: React.ReactNode;
}) {
  return (
    <article className="flex flex-col gap-3 rounded-2xl border border-line bg-white p-5">
      <header className="flex items-start justify-between gap-2">
        <div>
          <p className="text-xs font-medium tracking-wide text-muted uppercase">
            Module {moduleNo}
          </p>
          <h3 className="mt-0.5 text-base font-semibold">{title}</h3>
        </div>
        <div className="flex shrink-0 gap-1.5">
          {late && <StatusTag>Late</StatusTag>}
          <StatusTag>{status}</StatusTag>
        </div>
      </header>
      <div className="flex flex-wrap items-center justify-between gap-2 text-sm">
        <span className="flex items-center gap-1.5 text-muted">
          <CalendarDays className="size-4 text-primary-400" aria-hidden />
          {dueDate ? `Due ${formatDate(dueDate)}` : "No due date"}
        </span>
        <span className="font-semibold tabular-nums">
          {status === "Marked" && mark !== undefined
            ? `${mark} / ${totalMarks}`
            : `${totalMarks} marks`}
        </span>
      </div>
      {children}
    </article>
  );
}
