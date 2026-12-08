import { toCents, type MoneyInput } from "@/lib/money";

/**
 * Every date-based status rule lives here (B3 architecture rules, NFR-6.3).
 * Components draw these statuses; they never compute them.
 */

export type InstalmentStatus = "Paid" | "Part paid" | "Due" | "Overdue";

/** Today's calendar date in Sri Lanka, as UTC midnight (comparable with DATE columns). */
export function colomboToday(now = new Date()): Date {
  const ymd = new Intl.DateTimeFormat("en-CA", {
    timeZone: "Asia/Colombo",
    year: "numeric",
    month: "2-digit",
    day: "2-digit",
  }).format(now);
  return new Date(`${ymd}T00:00:00Z`);
}

/**
 * FR-7.1, FR-7.5: Paid when fully covered; Overdue when not fully paid and the
 * due date has passed; otherwise Part paid when something is paid, else Due.
 */
export function instalmentStatus(
  i: { amount: MoneyInput; paid: MoneyInput; dueDate: Date | null },
  today: Date = colomboToday(),
): InstalmentStatus {
  const amount = toCents(i.amount);
  const paid = toCents(i.paid);
  if (paid >= amount) return "Paid";
  if (i.dueDate && i.dueDate.getTime() < today.getTime()) return "Overdue";
  return paid > 0n ? "Part paid" : "Due";
}
