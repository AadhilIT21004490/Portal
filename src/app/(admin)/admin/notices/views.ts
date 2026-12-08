import "server-only";
import { formatDateTime } from "@/lib/dates";
import type { listNotices } from "@/server/services/notices";
import type { NoticeView } from "./notices-client";

type Row = Awaited<ReturnType<typeof listNotices>>["rows"][number];

/** Server rows to what the notice list draws. */
export function noticeView(r: Row): NoticeView {
  return {
    id: r.id,
    title: r.title,
    body: r.body,
    audienceLabel: r.audienceLabel,
    posted: formatDateTime(r.createdAt),
    postedBy: r.postedBy?.name ?? null,
    email: !r.emailRequested ? "none" : r.emailedAt ? "sent" : "sending",
    emailCount: r.emailCount,
    files: r.files.map((f) => ({ id: f.id, name: f.name, size: f.size })),
  };
}
