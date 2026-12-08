import { formatDay } from "@/lib/dates";
import { formatMoney, toCents } from "@/lib/money";
import { subtractMoney } from "@/server/payments-math";

/**
 * Prefilled WhatsApp reminder (FR-4.1, FR-18.2): names the overdue instalment
 * first, else the next one due, else the balance. Pure; unit tested.
 */
export function paymentReminderText(r: {
  name: string;
  course: string;
  batch: string;
  currency: string;
  balance: string;
  instalments: {
    label: string;
    amount: string;
    paid: string;
    dueDate: Date | null;
    status: string;
  }[];
}): string {
  const first = r.name.trim().split(/\s+/)[0];
  const hello = `Hi ${first}, this is ACL Academy about ${r.course} (${r.batch}).`;
  if (toCents(r.balance) <= 0n) return hello;
  const left = (i: { amount: string; paid: string }) =>
    formatMoney(subtractMoney(i.amount, i.paid), r.currency);
  const overdue = r.instalments.find((i) => i.status === "Overdue");
  if (overdue)
    return `${hello} Your ${overdue.label} of ${left(overdue)} was due on ${formatDay(overdue.dueDate!)} and is now overdue. Please pay and upload the receipt in the portal. Thank you!`;
  const next = r.instalments.find((i) => i.status !== "Paid" && i.dueDate);
  if (next)
    return `${hello} A friendly reminder that your ${next.label} of ${left(next)} is due on ${formatDay(next.dueDate!)}. Thank you!`;
  return `${hello} A friendly reminder that your balance of ${formatMoney(r.balance, r.currency)} is due. Thank you!`;
}
