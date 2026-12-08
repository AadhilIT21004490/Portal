/**
 * Date display helpers (NFR-4.4, NFR-5.4).
 * Times are stored in UTC and shown in Asia/Colombo unless another zone is given
 * (mock interviews also show the candidate's own zone).
 * Month names come from a fixed list so the output never depends on the
 * browser locale or ICU version ("Sept" vs "Sep").
 */

export const ACL_TIME_ZONE = "Asia/Colombo";

export const MONTHS = [
  "Jan",
  "Feb",
  "Mar",
  "Apr",
  "May",
  "Jun",
  "Jul",
  "Aug",
  "Sep",
  "Oct",
  "Nov",
  "Dec",
];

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

/**
 * Calendar dates with no time (batch start and end, due dates) are stored as
 * DATE and arrive as UTC midnight, so they are formatted in UTC: the day never
 * shifts with the viewer's zone.
 */
export function formatDay(value: DateInput): string {
  return formatDate(value, "UTC");
}

/** DATE value -> "2026-12-08" for <input type="date">. */
export function toDateInputValue(value: DateInput | null | undefined): string {
  return value ? toDate(value).toISOString().slice(0, 10) : "";
}

/** "2026-12-08" from a form -> Date at UTC midnight, or null if blank or invalid. */
export function parseDateInput(text: string | null | undefined): Date | null {
  if (!text || !/^\d{4}-\d{2}-\d{2}$/.test(text)) return null;
  const d = new Date(`${text}T00:00:00Z`);
  return Number.isNaN(d.getTime()) || d.toISOString().slice(0, 10) !== text ? null : d;
}

/** Wall-clock "18:30" -> "6:30 PM". */
export function formatClockTime(hhmm: string): string {
  const m = /^(\d{2}):(\d{2})$/.exec(hhmm);
  if (!m) return hhmm;
  const h = Number(m[1]);
  return `${h % 12 === 0 ? 12 : h % 12}:${m[2]} ${h < 12 ? "AM" : "PM"}`;
}

/** Sri Lanka has no daylight saving: always UTC+05:30. */
const COLOMBO_OFFSET_MS = 330 * 60_000;

/** "2026-12-08" + "18:30" Sri Lanka wall-clock -> UTC instant, or null if either is invalid. */
export function colomboDateTime(dateText: string, hhmm: string): Date | null {
  const day = parseDateInput(dateText);
  const m = /^([01]\d|2[0-3]):([0-5]\d)$/.exec(hhmm);
  if (!day || !m) return null;
  return new Date(day.getTime() + (Number(m[1]) * 60 + Number(m[2])) * 60_000 - COLOMBO_OFFSET_MS);
}

/** UTC instant -> Sri Lanka { date: "2026-12-08", time: "18:30" } for form inputs. */
export function colomboInputs(value: DateInput | null | undefined): { date: string; time: string } {
  if (!value) return { date: "", time: "" };
  const local = new Date(toDate(value).getTime() + COLOMBO_OFFSET_MS).toISOString();
  return { date: local.slice(0, 10), time: local.slice(11, 16) };
}
