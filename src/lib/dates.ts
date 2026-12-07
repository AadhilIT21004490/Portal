/**
 * Date display helpers (NFR-4.4, NFR-5.4).
 * Times are stored in UTC and shown in Asia/Colombo unless another zone is given
 * (mock interviews also show the candidate's own zone).
 * Month names come from a fixed list so the output never depends on the
 * browser locale or ICU version ("Sept" vs "Sep").
 */

export const ACL_TIME_ZONE = "Asia/Colombo";

const MONTHS = ["Jan", "Feb", "Mar", "Apr", "May", "Jun", "Jul", "Aug", "Sep", "Oct", "Nov", "Dec"];

type DateInput = Date | string;

function toDate(value: DateInput): Date {
  const d = typeof value === "string" ? new Date(value) : value;
  if (Number.isNaN(d.getTime())) throw new RangeError(`Invalid date: ${String(value)}`);
  return d;
}

function partsIn(value: DateInput, timeZone: string) {
  const parts = new Intl.DateTimeFormat("en-US", {
    timeZone,
    year: "numeric",
    month: "numeric",
    day: "numeric",
    hour: "numeric",
    minute: "2-digit",
    hour12: true,
  }).formatToParts(toDate(value));
  const get = (type: Intl.DateTimeFormatPartTypes) =>
    parts.find((p) => p.type === type)?.value ?? "";
  return {
    year: get("year"),
    month: Number(get("month")),
    day: get("day").padStart(2, "0"),
    hour: get("hour"),
    minute: get("minute"),
    dayPeriod: get("dayPeriod").toUpperCase(),
  };
}

/** "07 Dec 2026" */
export function formatDate(value: DateInput, timeZone: string = ACL_TIME_ZONE): string {
  const p = partsIn(value, timeZone);
  return `${p.day} ${MONTHS[p.month - 1]} ${p.year}`;
}

/** "6:30 PM" */
export function formatTime(value: DateInput, timeZone: string = ACL_TIME_ZONE): string {
  const p = partsIn(value, timeZone);
  return `${p.hour}:${p.minute} ${p.dayPeriod}`;
}

/** "07 Dec 2026, 6:30 PM" */
export function formatDateTime(value: DateInput, timeZone: string = ACL_TIME_ZONE): string {
  return `${formatDate(value, timeZone)}, ${formatTime(value, timeZone)}`;
}

/** "Dec 2026", for grouping the class calendar by month. */
export function formatMonth(value: DateInput, timeZone: string = ACL_TIME_ZONE): string {
  const p = partsIn(value, timeZone);
  return `${MONTHS[p.month - 1]} ${p.year}`;
}
