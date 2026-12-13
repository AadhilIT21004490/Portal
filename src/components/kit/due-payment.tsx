import * as React from "react";
import { StatusTag } from "./status-tag";
import { formatDay } from "@/lib/dates";
import { formatMoney, toCents } from "@/lib/money";

/**
 * FR-7.1, FR-15.3: the "Due payment" section. Students pay any amount towards
 * the course fee; this shows what is still due, by when, and its status
 * (Paid, Part paid, Due, Overdue: computed in src/server/status.ts).
 * Shared by the admin student profile and the student portal.
 */
export function DuePayment({
  money,
  currency,
  action,
  className,
}: {
  money: {
    net: string;
    paid: string;
    balance: string;
    dueDate: Date | null;
    status: string;
  };
  currency: string;
  /** e.g. the portal's "Pay & upload" button, shown while something is due. */
  action?: React.ReactNode;
  className?: string;
}) {
  const owing = toCents(money.balance) > 0n;
  const overdue = money.status === "Overdue";
  return (
    <section
      aria-label="Due payment"
      className={`rounded-xl border px-4 py-3 ${
        overdue
          ? "border-danger/40 bg-danger-50"
          : owing
            ? "border-line bg-white"
            : "border-line bg-success-50"
      } ${className ?? ""}`}
    >
      <div className="flex flex-wrap items-center justify-between gap-3">
        <div className="min-w-0">
          <h3 className="text-xs font-medium text-muted">Due payment</h3>
          <p
            className={`font-display text-xl font-semibold tabular-nums ${
              owing ? "text-danger" : "text-success"
            }`}
          >
            {owing ? formatMoney(money.balance, currency) : "Fully paid"}
          </p>
          <p className="text-xs text-muted">
            {owing
              ? money.dueDate
                ? `${overdue ? "Was due" : "Due by"} ${formatDay(money.dueDate)}`
                : "Due date to be confirmed"
              : `${formatMoney(money.paid, currency)} paid`}
            {owing &&
              ` · ${formatMoney(money.paid, currency)} of ${formatMoney(money.net, currency)} paid`}
          </p>
        </div>
        <div className="flex shrink-0 items-center gap-2">
          <StatusTag>{money.status}</StatusTag>
          {owing && action}
        </div>
      </div>
    </section>
  );
}
