import { Paperclip } from "lucide-react";
import { StatusTag } from "@/components/kit";
import { formatDateTime } from "@/lib/dates";
import type { PortalData } from "@/server/services/portal";

/** FR-15.6: notices for the student's batches, courses and everyone. */
export function PortalNotices({ data }: { data: PortalData }) {
  if (!data.notices.length)
    return (
      <p className="rounded-2xl border border-dashed border-line bg-white px-4 py-10 text-center text-sm text-muted">
        No notices yet.
      </p>
    );
  return (
    <ul className="grid gap-3" aria-label="Notices">
      {data.notices.map((n) => (
        <li key={n.id} className="rounded-2xl border border-line bg-white p-4">
          <div className="flex flex-wrap items-center gap-2">
            <h2 className="font-semibold">{n.title}</h2>
            <StatusTag tone="neutral">{n.audienceLabel}</StatusTag>
          </div>
          <p className="mt-0.5 text-xs text-muted">{formatDateTime(n.createdAt)}</p>
          <p className="mt-3 text-sm whitespace-pre-line">{n.body}</p>
          {n.files.length > 0 && (
            <ul className="mt-3 grid gap-1">
              {n.files.map((f) => (
                <li key={f.id}>
                  <a
                    href={`/api/files/${f.id}`}
                    target="_blank"
                    rel="noopener noreferrer"
                    className="inline-flex items-center gap-1.5 text-sm text-primary hover:underline"
                  >
                    <Paperclip className="size-4" aria-hidden /> {f.name}
                  </a>
                </li>
              ))}
            </ul>
          )}
        </li>
      ))}
    </ul>
  );
}
