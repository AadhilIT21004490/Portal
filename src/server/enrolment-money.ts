import { toCents } from "@/lib/money";
import { allocatePaid, balanceOf, netFee } from "@/server/payments-math";
import { colomboToday, instalmentStatus } from "@/server/status";

/**
 * One enrolment's money: the figures the batch list, the profile and (Phase 6)
 * the student's own payments page all show (FR-7.4, FR-15.3). Pure; the paid
 * figure comes from the payments service (confirmed minus refunds).
 */
export function enrolmentMoney(
  e: {
    fee: { toString(): string };
    discountAmount: { toString(): string };
    instalments: {
      number: number;
      label: string;
      amount: { toString(): string };
      dueDate: Date | null;
    }[];
  },
  money: { paid: string; refunded?: string; pendingCount?: number },
  today = colomboToday(),
) {
  const net = netFee(e.fee.toString(), e.discountAmount.toString());
  const { paid: perInstalment } = allocatePaid(
    e.instalments.map((i) => i.amount.toString()),
    money.paid,
  );
  const { balance, overpaid } = balanceOf(net, money.paid);
  return {
    net,
    paid: money.paid,
    refunded: money.refunded ?? "0.00",
    pendingCount: money.pendingCount ?? 0,
    balance,
    overpaid,
    discounted: toCents(e.discountAmount.toString()) > 0n,
    instalments: e.instalments.map((i, idx) => ({
      number: i.number,
      label: i.label,
      amount: i.amount.toString(),
      dueDate: i.dueDate,
      paid: perInstalment[idx]!,
      status: instalmentStatus(
        { amount: i.amount.toString(), paid: perInstalment[idx]!, dueDate: i.dueDate },
        today,
      ),
    })),
  };
}
