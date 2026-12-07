import * as React from "react";
import { CalendarClock, FolderOpen, Plus, Video } from "lucide-react";
import { cn } from "@/lib/cn";
import { formatDate, formatTime } from "@/lib/dates";
import { StatusTag } from "./status-tag";

export type ClassState = "empty" | "upcoming" | "today" | "done";

const STATE_STYLE: Record<ClassState, string> = {
  empty: "border-dashed border-primary-200 bg-white/60",
  upcoming: "border-line bg-white",
  today: "border-accent bg-accent-50 ring-1 ring-accent",
  done: "border-line bg-primary-50/60",
};

const STATE_LABEL: Record<Exclude<ClassState, "empty">, string> = {
  upcoming: "Upcoming",
  today: "Today",
  done: "Completed",
};

/**
 * One class in the calendar (FR-5.1). The state is computed on the server by
 * src/server/status.ts (from Phase 5); this component only draws it.
 */
export function ClassTile({
  number,
  topic,
  startsAt,
  state,
  fileCount = 0,
  meetingLink,
  children,
}: {
  number: number;
  topic?: string;
  startsAt?: Date | string | null;
  state: ClassState;
  fileCount?: number;
  meetingLink?: string;
  /** Slot for a DropZone or file list. */
  children?: React.ReactNode;
}) {
  const label = `Class ${String(number).padStart(2, "0")}`;
  return (
    <article className={cn("flex flex-col gap-2 rounded-2xl border p-4", STATE_STYLE[state])}>
      <header className="flex items-center justify-between gap-2">
        <h3 className="text-sm font-semibold text-primary">{label}</h3>
        {state === "empty" ? (
          <span className="flex items-center gap-1 text-xs text-muted">
            <Plus className="size-3.5" aria-hidden /> Empty slot
          </span>
        ) : (
          <StatusTag>{STATE_LABEL[state]}</StatusTag>
        )}
      </header>
      {topic && <p className="text-sm font-medium text-ink">{topic}</p>}
      <p className="flex items-center gap-1.5 text-xs text-muted">
        <CalendarClock className="size-3.5" aria-hidden />
        {startsAt ? `${formatDate(startsAt)} · ${formatTime(startsAt)}` : "Date not set"}
      </p>
      <div className="flex flex-wrap items-center gap-3 text-xs">
        {fileCount > 0 ? (
          <span className="flex items-center gap-1 font-medium text-success">
            <FolderOpen className="size-3.5" aria-hidden /> Ready to view · {fileCount}{" "}
            {fileCount === 1 ? "file" : "files"}
          </span>
        ) : (
          <span className="flex items-center gap-1 text-muted">
            <FolderOpen className="size-3.5" aria-hidden /> No materials yet
          </span>
        )}
        {meetingLink && state !== "done" && (
          <a
            href={meetingLink}
            target="_blank"
            rel="noopener noreferrer"
            className="flex items-center gap-1 font-medium text-primary hover:underline"
          >
            <Video className="size-3.5" aria-hidden /> Join
          </a>
        )}
      </div>
      {children}
    </article>
  );
}
