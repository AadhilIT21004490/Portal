import * as React from "react";
import { CalendarClock, UserRound } from "lucide-react";
import { ACL_TIME_ZONE, formatDateTime } from "@/lib/dates";
import { StatusTag, statusTone } from "./status-tag";

export type MockStatus = "Scheduled" | "Completed" | "Cancelled" | "No-show";
export type ReportStatus = "Sent" | "Pending" | "Overdue";

/**
 * One mock interview (FR-10.3, FR-10.4). Shows Colombo time and, when different,
 * the candidate's own time zone (NFR-5.4). Report status is computed on the server.
 */
export function MockCard({
  number,
  startsAt,
  candidateTimeZone,
  kind,
  interviewer,
  status,
  reportStatus,
  children,
}: {
  number: 1 | 2 | 3;
  startsAt?: Date | string | null;
  candidateTimeZone?: string;
  kind?: string;
  interviewer?: string;
  status: MockStatus;
  reportStatus?: ReportStatus;
  /** Slot for TeamsLinkBox, files and the report. */
  children?: React.ReactNode;
}) {
  const showLocal = candidateTimeZone && candidateTimeZone !== ACL_TIME_ZONE;
  return (
    <article className="flex flex-col gap-3 rounded-2xl border border-line bg-white p-5">
      <header className="flex flex-wrap items-center justify-between gap-2">
        <h3 className="text-base font-semibold text-primary">Mock {number}</h3>
        <div className="flex gap-1.5">
          <StatusTag>{status}</StatusTag>
          {reportStatus && (
            <StatusTag
              tone={statusTone(reportStatus)}
            >{`Report ${reportStatus.toLowerCase()}`}</StatusTag>
          )}
        </div>
      </header>
      <dl className="grid gap-1.5 text-sm">
        <div className="flex items-start gap-2">
          <CalendarClock className="mt-0.5 size-4 text-primary-400" aria-hidden />
          <dt className="sr-only">Date and time</dt>
          <dd>
            {startsAt ? (
              <>
                <span className="font-medium">{formatDateTime(startsAt)}</span>{" "}
                <span className="text-muted">Sri Lanka</span>
                {showLocal && (
                  <span className="block text-muted">
                    {formatDateTime(startsAt, candidateTimeZone)} ({candidateTimeZone})
                  </span>
                )}
              </>
            ) : (
              <span className="text-muted">Not scheduled</span>
            )}
          </dd>
        </div>
        {(kind || interviewer) && (
          <div className="flex items-center gap-2 text-muted">
            <UserRound className="size-4 text-primary-400" aria-hidden />
            <dt className="sr-only">Type and interviewer</dt>
            <dd>{[kind, interviewer].filter(Boolean).join(" · ")}</dd>
          </div>
        )}
      </dl>
      {children}
    </article>
  );
}
