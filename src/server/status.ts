import { toCents, type MoneyInput } from "@/lib/money";

/**
 * Every date-based status rule lives here (B3 architecture rules, NFR-6.3).
 * Components draw these statuses; they never compute them.
 */

export type FeeStatus = "Paid" | "Part paid" | "Due" | "Overdue";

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
 * FR-7.1, FR-7.5: an enrolment's course fee is Paid when fully covered;
 * Overdue when not fully paid and the due date has passed; otherwise Part paid
 * when something is paid, else Due.
 */
export function feeStatus(
  i: { amount: MoneyInput; paid: MoneyInput; dueDate: Date | null },
  today: Date = colomboToday(),
): FeeStatus {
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

export const OVERDUE_AGES = ["1–30 days", "31–60 days", "Over 60 days"] as const;
export type OverdueAge = (typeof OVERDUE_AGES)[number];

/** FR-2.7: how long a balance has been overdue, or null when its due date has not passed. */
export function overdueAge(dueDate: Date, today: Date = colomboToday()): OverdueAge | null {
  const late = -daysUntil(dueDate, today);
  if (late <= 0) return null;
  return late <= 30 ? "1–30 days" : late <= 60 ? "31–60 days" : "Over 60 days";
}

/**
 * FR-17.2: which nightly reminder a course fee needs, if any. "due_soon" in
 * the 3 days before its due date, "overdue" once it has passed; each is sent
 * once (the sent-at stamps). Paid fees and those with no due date get none.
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

export type MockReportStatus = "Sent" | "Pending" | "Overdue";

/** Days after which an unsent mock report is overdue (FR-10.4). */
export const REPORT_DAYS = 3;

/**
 * FR-10.4: "Sent" once the report is uploaded. Otherwise, after the mock has
 * taken place, "Pending" for up to 3 Sri Lanka days and "Overdue" after that.
 * Mocks still ahead, without a date, cancelled or missed (no-show) need no report.
 */
export function mockReportStatus(
  m: { startsAt: Date | null; status: string; reportSentAt: Date | null },
  now: Date = new Date(),
): MockReportStatus | null {
  if (m.reportSentAt) return "Sent";
  if (!m.startsAt || m.status === "cancelled" || m.status === "no_show") return null;
  if (m.startsAt.getTime() > now.getTime()) return null;
  const daysSince = -daysUntil(colomboToday(m.startsAt), colomboToday(now));
  return daysSince > REPORT_DAYS ? "Overdue" : "Pending";
}

export type AssessmentStatus = "Not submitted" | "Submitted" | "Marked" | "Overdue";

/** FR-11.2: work is late when it arrives after the due date's Sri Lanka day. */
export function isLateSubmission(submittedAt: Date, dueDate: Date | null): boolean {
  return !!dueDate && colomboToday(submittedAt).getTime() > dueDate.getTime();
}

/**
 * FR-11.2: "Marked" once a version is marked, "Submitted" when a version is in,
 * "Overdue" when nothing is in and the due date has passed, else "Not submitted".
 */
export function assessmentStatus(
  dueDate: Date | null,
  versions: { markedAt: Date | null }[],
  today: Date = colomboToday(),
): AssessmentStatus {
  if (versions.some((v) => v.markedAt)) return "Marked";
  if (versions.length) return "Submitted";
  if (dueDate && dueDate.getTime() < today.getTime()) return "Overdue";
  return "Not submitted";
}
