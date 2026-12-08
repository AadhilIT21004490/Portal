import * as React from "react";
import { cn } from "@/lib/cn";

export type StatusTone = "success" | "warning" | "danger" | "info" | "neutral" | "accent";

const TONES: Record<StatusTone, string> = {
  success: "bg-success-50 text-success",
  warning: "bg-warning-50 text-warning",
  danger: "bg-danger-50 text-danger",
  info: "bg-primary-50 text-primary-700",
  neutral: "bg-stone-100 text-muted",
  accent: "bg-accent-100 text-accent-800",
};

/** Default tone for every status label used in the spec. Unknown labels are neutral. */
const STATUS_TONES: Record<string, StatusTone> = {
  paid: "success",
  confirmed: "success",
  approved: "success",
  sent: "success",
  marked: "success",
  completed: "success",
  done: "success",
  "part paid": "warning",
  pending: "warning",
  "awaiting check": "warning",
  due: "warning",
  submitted: "warning",
  today: "accent",
  running: "accent",
  overdue: "danger",
  rejected: "danger",
  cancelled: "danger",
  "no-show": "danger",
  late: "danger",
  upcoming: "info",
  scheduled: "info",
  new: "info",
  "not submitted": "neutral",
  archived: "neutral",
  inactive: "neutral",
};

export function statusTone(label: string): StatusTone {
  return STATUS_TONES[label.toLowerCase()] ?? "neutral";
}

export function StatusTag({
  children,
  tone,
  className,
}: {
  children: string;
  tone?: StatusTone;
  className?: string;
}) {
  return (
    <span
      className={cn(
        "inline-flex items-center rounded-full px-2.5 py-0.5 text-xs font-medium whitespace-nowrap",
        TONES[tone ?? statusTone(children)],
        className,
      )}
    >
      {children}
    </span>
  );
}
