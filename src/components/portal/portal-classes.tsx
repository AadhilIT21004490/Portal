import { CalendarClock, Download, FolderOpen, Link2, User } from "lucide-react";
import { StatusTag, TeamsLinkBox } from "@/components/kit";
import { formatBytes } from "@/lib/files";
import { formatDate, formatTime } from "@/lib/dates";
import { cn } from "@/lib/cn";
import type { PortalData } from "@/server/services/portal";
import { CLASS_STATE_LABEL, pad2 } from "./links";

type Cls = NonNullable<
  PortalData["enrolments"][number]["classes"]
>["groups"][number]["classes"][number];

/** FR-15.2: classes by month with topic, date, meeting link and a "Ready to view" materials panel. */
export function PortalClasses({ data }: { data: PortalData }) {
  const withClasses = data.enrolments.filter((e) => e.classes);
  if (!withClasses.length)
    return (
      <p className="rounded-2xl border border-dashed border-line bg-white px-4 py-10 text-center text-sm text-muted">
        You have no class course right now.
      </p>
    );
  return (
    <div className="grid gap-8">
      {withClasses.map((e) => (
        <section key={e.id} aria-labelledby={`c-${e.id}`}>
          <h2 id={`c-${e.id}`} className="text-lg font-semibold text-primary">
            {e.course.name} <span className="font-normal text-muted">· {e.batch.code}</span>
          </h2>
          <p className="mb-4 text-sm text-muted">
            {e.classes!.completed} of {e.classes!.total} classes completed
          </p>
          {e.classes!.groups.length === 0 && (
            <p className="text-sm text-muted">Your class schedule will appear here soon.</p>
          )}
          <div className="grid gap-6">
            {e.classes!.groups.map((g) => (
              <div key={g.month}>
                <h3 className="mb-2 text-sm font-semibold tracking-wide text-muted uppercase">
                  {g.month}
                </h3>
                <ol className="grid gap-3 tab:grid-cols-2">
                  {g.classes.map((c) => (
                    <li key={c.id}>
                      <ClassCard c={c} />
                    </li>
                  ))}
                </ol>
              </div>
            ))}
          </div>
        </section>
      ))}
    </div>
  );
}

function ClassCard({ c }: { c: Cls }) {
  const label = `Class ${pad2(c.number)}`;
  return (
    <article
      aria-label={label}
      className={cn(
        "grid gap-2 rounded-2xl border bg-white p-4",
        c.state === "today" ? "border-accent ring-1 ring-accent" : "border-line",
      )}
    >
      <header className="flex items-center justify-between gap-2">
        <h4 className="text-sm font-semibold text-primary">{label}</h4>
        <span className="flex gap-1">
          {c.rescheduled && c.state !== "done" && <StatusTag tone="warning">Rescheduled</StatusTag>}
          <StatusTag>{CLASS_STATE_LABEL[c.state]}</StatusTag>
        </span>
      </header>
      {c.topic && <p className="font-medium">{c.topic}</p>}
      <p className="flex items-center gap-1.5 text-sm text-muted">
        <CalendarClock className="size-4" aria-hidden />
        {c.startsAt
          ? `${formatDate(c.startsAt)} · ${formatTime(c.startsAt)}`
          : "Date to be confirmed"}
      </p>
      {c.lecturer && (
        <p className="flex items-center gap-1.5 text-sm text-muted">
          <User className="size-4" aria-hidden /> {c.lecturer}
        </p>
      )}
      {c.state !== "done" && c.meetingLink && <TeamsLinkBox url={c.meetingLink} />}
      {c.notes && <p className="text-sm whitespace-pre-line">{c.notes}</p>}
      {c.links.length > 0 && (
        <ul className="grid gap-1 text-sm">
          {c.links.map((l) => (
            <li key={l}>
              <a
                href={l}
                target="_blank"
                rel="noopener noreferrer"
                className="flex items-center gap-1 break-all text-primary hover:underline"
              >
                <Link2 className="size-3.5 shrink-0" aria-hidden /> {l}
              </a>
            </li>
          ))}
        </ul>
      )}
      {c.files.length > 0 ? (
        <details className="group rounded-xl border border-success/30 bg-success-50">
          <summary className="flex cursor-pointer items-center gap-1.5 px-3 py-2 text-sm font-medium text-success">
            <FolderOpen className="size-4" aria-hidden /> Ready to view · {c.files.length}{" "}
            {c.files.length === 1 ? "file" : "files"}
          </summary>
          <ul className="grid gap-1 border-t border-success/20 bg-white px-3 py-2">
            {c.files.map((f) => (
              <li key={f.id} className="flex items-center gap-2 text-sm">
                <a
                  href={`/api/files/${f.id}`}
                  target="_blank"
                  rel="noopener noreferrer"
                  className="min-w-0 flex-1 truncate text-primary hover:underline"
                >
                  {f.name}
                </a>
                {f.size !== null && (
                  <span className="shrink-0 text-xs text-muted">{formatBytes(f.size)}</span>
                )}
                <a
                  href={`/api/files/${f.id}?download=1`}
                  className="shrink-0 rounded p-1 text-muted hover:text-primary"
                  aria-label={`Download ${f.name}`}
                >
                  <Download className="size-4" aria-hidden />
                </a>
              </li>
            ))}
          </ul>
        </details>
      ) : (
        <p className="flex items-center gap-1.5 text-sm text-muted">
          <FolderOpen className="size-4" aria-hidden /> No materials yet
        </p>
      )}
    </article>
  );
}
