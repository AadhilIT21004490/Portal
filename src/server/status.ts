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

const DAY_MS = 24 * 3600_000;

/** Whole days from `today` to a DATE (both UTC midnight). */
export function daysUntil(date: Date, today: Date = colomboToday()): number {
  return Math.round((date.getTime() - today.getTime()) / DAY_MS);
}

/**
 * FR-17.2: which nightly reminder an instalment needs, if any. "due_soon" in
 * the 3 days before its due date, "overdue" once it has passed; each is sent
 * once (the sent-at stamps). Paid instalments and those with no due date get none.
 */
export function reminderFor(
  i: {
    amount: MoneyInput;
    paid: MoneyInput;
    dueDate: Date | null;
    dueSoonSentAt: Date | null;
    overdueSentAt: Date | null;
  },
  today: Date = colomboToday(),
): "due_soon" | "overdue" | null {
  if (!i.dueDate || toCents(i.paid) >= toCents(i.amount)) return null;
  const days = daysUntil(i.dueDate, today);
  if (days < 0) return i.overdueSentAt ? null : "overdue";
  if (days <= 3) return i.dueSoonSentAt ? null : "due_soon";
  return null;
}

export type ClassStatus = "upcoming" | "today" | "done";

/**
 * FR-5.1: a class is "today" on its Sri Lanka calendar day, "done" (completed)
 * on later days, otherwise "upcoming". A class with no date yet is upcoming.
 */
export function classStatus(startsAt: Date | null, now: Date = new Date()): ClassStatus {
  if (!startsAt) return "upcoming";
  const day = colomboToday(startsAt).getTime();
  const today = colomboToday(now).getTime();
  if (day === today) return "today";
  return day < today ? "done" : "upcoming";
}
