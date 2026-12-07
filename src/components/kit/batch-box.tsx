import Link from "next/link";
import { CalendarDays, Clock, Users } from "lucide-react";
import { formatDate } from "@/lib/dates";
import { StatusTag } from "./status-tag";

/** One batch or session on the course page (FR-3.2). */
export function BatchBox({
  href,
  code,
  status,
  startDate,
  endDate,
  classDays,
  classTime,
  totalClasses,
  classesCompleted,
  studentCount,
}: {
  href: string;
  code: string;
  status: "Upcoming" | "Running" | "Completed";
  startDate?: Date | string;
  endDate?: Date | string;
  classDays?: string;
  classTime?: string;
  totalClasses?: number;
  classesCompleted?: number;
  studentCount: number;
}) {
  const pct =
    totalClasses && classesCompleted !== undefined
      ? Math.min(100, Math.round((classesCompleted / totalClasses) * 100))
      : null;
  return (
    <Link
      href={href}
      className="flex flex-col gap-3 rounded-2xl border border-line bg-white p-5 transition-shadow hover:shadow-md"
    >
      <div className="flex items-center justify-between gap-2">
        <h3 className="text-lg font-semibold text-primary">{code}</h3>
        <StatusTag>{status}</StatusTag>
      </div>
      <dl className="grid gap-1.5 text-sm text-muted">
        <div className="flex items-center gap-2">
          <CalendarDays className="size-4 text-primary-400" aria-hidden />
          <dt className="sr-only">Dates</dt>
          <dd>
            {startDate ? formatDate(startDate) : "Start not set"} –{" "}
            {endDate ? formatDate(endDate) : "End not set"}
          </dd>
        </div>
        {(classDays || classTime) && (
          <div className="flex items-center gap-2">
            <Clock className="size-4 text-primary-400" aria-hidden />
            <dt className="sr-only">Class days and time</dt>
            <dd>{[classDays, classTime].filter(Boolean).join(" · ")}</dd>
          </div>
        )}
        <div className="flex items-center gap-2">
          <Users className="size-4 text-primary-400" aria-hidden />
          <dt className="sr-only">Students</dt>
          <dd>{studentCount} students</dd>
        </div>
      </dl>
      {pct !== null && (
        <div>
          <div className="mb-1 flex justify-between text-xs text-muted">
            <span>Classes</span>
            <span className="tabular-nums">
              {classesCompleted} of {totalClasses}
            </span>
          </div>
          <div
            className="h-2 overflow-hidden rounded-full bg-primary-50"
            role="progressbar"
            aria-valuenow={pct}
            aria-valuemin={0}
            aria-valuemax={100}
            aria-label={`${classesCompleted} of ${totalClasses} classes completed`}
          >
            <div className="h-full rounded-full bg-accent" style={{ width: `${pct}%` }} />
          </div>
        </div>
      )}
    </Link>
  );
}
