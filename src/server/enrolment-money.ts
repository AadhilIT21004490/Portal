import { toCents } from "@/lib/money";
import { balanceOf, netFee } from "@/server/payments-math";
import { colomboToday, feeStatus } from "@/server/status";

/**
 * One enrolment's money: the figures the batch list, the profile and the
 * student's own payments page all show (FR-7.1, FR-7.4, FR-15.3). Pure; the
 * paid figure comes from the payments service (confirmed minus refunds).
 * Students pay any amount towards the fee; what is left is the balance due.
 */
export function enrolmentMoney(
  e: {
    fee: { toString(): string };
    discountAmount: { toString(): string };
    /** The one live "Course fee" row, which carries the due date. */
    instalments: { dueDate: Date | null }[];
  },
  money: { paid: string; refunded?: string; pendingCount?: number },
  today = colomboToday(),
) {
  const net = netFee(e.fee.toString(), e.discountAmount.toString());
  const { balance, overpaid } = balanceOf(net, money.paid);
  const dueDate = e.instalments[0]?.dueDate ?? null;
  return {
    net,
    paid: money.paid,
    refunded: money.refunded ?? "0.00",
    pendingCount: money.pendingCount ?? 0,
    balance,
    overpaid,
    discounted: toCents(e.discountAmount.toString()) > 0n,
    /** When the balance is due by (null: not set). */
    dueDate,
    status: feeStatus({ amount: net, paid: money.paid, dueDate }, today),
  };
}

export type EnrolmentMoney = ReturnType<typeof enrolmentMoney>;
