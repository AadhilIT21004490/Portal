import "server-only";
import { toDateInputValue } from "@/lib/dates";
import { currentRates } from "@/server/services/exchange-rates";
import { colomboToday } from "@/server/status";
import type { EnrolmentRef, PaymentRef, Rates } from "./payment-dialogs";

/** Plain props for the payment dialogs, built on the server. */

export function enrolmentRef(
  e: {
    id: string;
    currency: string;
    instalments: { number: number; label: string; dueDate: Date | null }[];
  },
  label: string,
): EnrolmentRef {
  return {
    id: e.id,
    label,
    currency: e.currency,
    instalments: e.instalments.map((i) => ({
      number: i.number,
      label: i.label,
      dueDate: toDateInputValue(i.dueDate),
    })),
  };
}

export function paymentRef(
  p: {
    id: string;
    status: "pending" | "confirmed" | "rejected";
    amount: { toString(): string };
    currency: string;
    rateToLkr: { toFixed(n: number): string };
    instalmentNo: number | null;
    paidOn: Date;
    method: string | null;
    bankName: string | null;
    receiptNo: string | null;
  },
  receiptCount: number,
): PaymentRef {
  return {
    id: p.id,
    status: p.status,
    amount: p.amount.toString(),
    currency: p.currency,
    rateToLkr: p.rateToLkr.toFixed(6),
    instalmentNo: p.instalmentNo,
    paidOn: toDateInputValue(p.paidOn),
    method: p.method ?? "",
    bankName: p.bankName ?? "",
    receiptNo: p.receiptNo ?? "",
    receiptCount,
  };
}

export async function ratesMap(): Promise<Rates> {
  return Object.fromEntries((await currentRates()).map((r) => [r.currency, r.rate]));
}

export function todayInput() {
  return toDateInputValue(colomboToday());
}
