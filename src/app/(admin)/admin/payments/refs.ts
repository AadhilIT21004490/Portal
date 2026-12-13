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
    instalments: { dueDate: Date | null }[];
  },
  label: string,
): EnrolmentRef {
  return {
    id: e.id,
    label,
    currency: e.currency,
    dueDate: toDateInputValue(e.instalments[0]?.dueDate ?? null),
  };
}

export function paymentRef(
  p: {
    id: string;
    status: "pending" | "confirmed" | "rejected";
    amount: { toString(): string };
    currency: string;
    rateToLkr: { toFixed(n: number): string };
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
