import Link from "next/link";
import { StackTable, StatusTag } from "@/components/kit";
import { formatDay } from "@/lib/dates";
import { formatMoney } from "@/lib/money";
import type { listPayments } from "@/server/services/payments";
import { PaymentActions, type Rates } from "./payment-dialogs";
import { enrolmentRef, paymentRef } from "./refs";

type Row = Awaited<ReturnType<typeof listPayments>>["rows"][number];

export const PAYMENT_STATUS_LABEL = {
  pending: "Awaiting check",
  confirmed: "Confirmed",
  rejected: "Rejected",
} as const;

const SOURCE_LABEL = {
  admin: "ACL",
  student: "Student upload",
  registration: "Registration",
} as const;

/** Payments across students (FR-7.6, FR-7.7), with the actions for each. */
export function PaymentsTable({
  rows,
  rates,
  emptyText,
  showCourse = true,
}: {
  rows: Row[];
  rates: Rates;
  emptyText: string;
  showCourse?: boolean;
}) {
  return (
    <StackTable
      caption="Payments"
      rows={rows}
      rowKey={(p) => p.id}
      emptyText={emptyText}
      columns={[
        {
          key: "student",
          header: "Student",
          primary: true,
          cell: (p) => (
            <Link
              href={`/admin/students/${p.enrolment.student.id}`}
              className="font-medium text-primary hover:underline"
            >
              {p.enrolment.student.fullName}
            </Link>
          ),
        },
        ...(showCourse
          ? [
              {
                key: "course",
                header: "Course",
                wrap: true,
                cell: (p: Row) => `${p.enrolment.batch.course.code} · ${p.enrolment.batch.code}`,
              },
            ]
          : []),
        { key: "date", header: "Paid on", cell: (p) => formatDay(p.paidOn) },
        {
          key: "amount",
          header: "Amount",
          align: "right",
          cell: (p) => formatMoney(p.amount, p.currency),
        },
        {
          key: "lkr",
          header: "LKR",
          align: "right",
          cell: (p) =>
            p.status === "confirmed" ? (
              <span title={`Rate ${p.rateToLkr.toFixed(6)}, locked`}>
                {formatMoney(p.amountLkr, "LKR")}
              </span>
            ) : (
              <span className="text-muted">not counted</span>
            ),
        },
        { key: "source", header: "From", hideOnCard: true, cell: (p) => SOURCE_LABEL[p.source] },
        {
          key: "status",
          header: "Status",
          cell: (p) => <StatusTag>{PAYMENT_STATUS_LABEL[p.status]}</StatusTag>,
        },
        {
          key: "actions",
          header: "",
          align: "right",
          cell: (p) => (
            <PaymentActions
              payment={paymentRef(p, p.receiptCount)}
              enrolment={enrolmentRef(
                p.enrolment,
                `${p.enrolment.student.fullName} · ${p.enrolment.batch.course.code} ${p.enrolment.batch.code}`,
              )}
              rates={rates}
            />
          ),
        },
      ]}
    />
  );
}
