import { formatDay } from "@/lib/dates";
import { formatMoney, toCents } from "@/lib/money";

/**
 * Prefilled WhatsApp reminder (FR-4.1, FR-18.2): the balance due, saying when
 * it was or is due. Pure; unit tested.
 */
export function paymentReminderText(r: {
  name: string;
  course: string;
  batch: string;
  currency: string;
  balance: string;
  dueDate: Date | null;
  status: string;
}): string {
  const first = r.name.trim().split(/\s+/)[0];
  const hello = `Hi ${first}, this is ACL Academy about ${r.course} (${r.batch}).`;
  if (toCents(r.balance) <= 0n) return hello;
  const left = formatMoney(r.balance, r.currency);
  if (r.status === "Overdue" && r.dueDate)
    return `${hello} Your balance of ${left} was due on ${formatDay(r.dueDate)} and is now overdue. Please pay and upload the receipt in the portal. Thank you!`;
  if (r.dueDate)
    return `${hello} A friendly reminder that your balance of ${left} is due on ${formatDay(r.dueDate)}. Thank you!`;
  return `${hello} A friendly reminder that your balance of ${left} is due. Thank you!`;
}
