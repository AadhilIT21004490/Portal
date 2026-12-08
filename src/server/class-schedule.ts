import { WEEKDAYS, type Weekday } from "@/lib/courses";
import { colomboDateTime, formatMonth } from "@/lib/dates";

/**
 * Class calendar maths (FR-5.1, FR-5.3). Pure so it is unit tested.
 */

const DAY_MS = 24 * 3600_000;

/** Weekday code of a DATE (UTC midnight). */
function weekdayOf(day: Date): Weekday {
  // getUTCDay: 0 = Sunday. WEEKDAYS starts on Monday.
  return WEEKDAYS[(day.getUTCDay() + 6) % 7]!;
}

/**
 * Dates of the first `count` classes from the batch start date on the batch's
 * class days, at its class times (Sri Lanka wall clock). Returns [] when the
 * batch has no start date, class days or start time: the classes then stay
 * undated until ACL sets them.
 */
export function scheduleDates(
  batch: {
    startDate: Date | null;
    classDays: string[];
    classStartTime: string | null;
    classEndTime: string | null;
  },
  count: number,
): { startsAt: Date; endsAt: Date | null }[] {
  const days = new Set(batch.classDays);
  if (!batch.startDate || !batch.classStartTime || days.size === 0 || count <= 0) return [];
  const out: { startsAt: Date; endsAt: Date | null }[] = [];
  // Two years of days is far more than any batch needs; it guards a bad input.
  for (let i = 0; out.length < count && i < 730; i++) {
    const day = new Date(batch.startDate.getTime() + i * DAY_MS);
    if (!days.has(weekdayOf(day))) continue;
    const ymd = day.toISOString().slice(0, 10);
    const startsAt = colomboDateTime(ymd, batch.classStartTime);
    if (!startsAt) return [];
    const end = batch.classEndTime ? colomboDateTime(ymd, batch.classEndTime) : null;
    out.push({ startsAt, endsAt: end && end > startsAt ? end : null });
  }
  return out;
}

/** "Class 03" */
export function classLabel(n: number): string {
  return `Class ${String(n).padStart(2, "0")}`;
}

/**
 * Calendar slots 1..N (FR-5.3): N is the batch's total classes or the highest
 * class number, whichever is larger. Slots with no class are empty drop boxes.
 */
export function classSlots<T extends { number: number }>(
  classes: T[],
  totalClasses: number | null,
): { number: number; cls: T | null }[] {
  const byNumber = new Map(classes.map((c) => [c.number, c]));
  const top = Math.max(totalClasses ?? 0, ...classes.map((c) => c.number), 0);
  return Array.from({ length: top }, (_, i) => ({
    number: i + 1,
    cls: byNumber.get(i + 1) ?? null,
  }));
}

/**
 * Group slots by the Sri Lanka month of their class date, in date order.
 * Empty slots and undated classes go in a final "Date not set" group, by number.
 */
export function groupByMonth<T extends { number: number; startsAt: Date | null }>(
  slots: { number: number; cls: T | null }[],
): { month: string; slots: { number: number; cls: T | null }[] }[] {
  const dated = slots
    .filter((s) => s.cls?.startsAt)
    .sort((a, b) => a.cls!.startsAt!.getTime() - b.cls!.startsAt!.getTime() || a.number - b.number);
  const groups: { month: string; slots: { number: number; cls: T | null }[] }[] = [];
  for (const s of dated) {
    const month = formatMonth(s.cls!.startsAt!);
    const last = groups.at(-1);
    if (last?.month === month) last.slots.push(s);
    else groups.push({ month, slots: [s] });
  }
  const undated = slots.filter((s) => !s.cls?.startsAt);
  if (undated.length) groups.push({ month: "Date not set", slots: undated });
  return groups;
}
