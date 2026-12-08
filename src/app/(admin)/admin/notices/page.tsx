import Link from "next/link";
import { Pager } from "@/components/kit";
import { PageHeader } from "@/components/layout/page-header";
import { cn } from "@/lib/cn";
import { requireAdmin } from "@/server/auth/guards";
import { coursesWithBatches } from "@/server/services/courses";
import { listNotices } from "@/server/services/notices";
import { NoticeList, PostNoticeDialog } from "./notices-client";
import { noticeView } from "./views";

export const metadata = { title: "Notices" };

const FILTERS = [
  { value: "", label: "All" },
  { value: "all", label: "To everyone" },
  { value: "course", label: "To a course" },
  { value: "batch", label: "To a batch" },
] as const;

/** Every notice, newest first, and posting to everyone, a course or a batch (FR-9.1, FR-9.2). */
export default async function NoticesPage({
  searchParams,
}: {
  searchParams: Promise<{ audience?: string; page?: string }>;
}) {
  await requireAdmin();
  const sp = await searchParams;
  const audience = FILTERS.some((f) => f.value === sp.audience && f.value)
    ? (sp.audience as "all" | "course" | "batch")
    : undefined;
  const page = Math.max(1, Number(sp.page) || 1);
  const [courses, notices] = await Promise.all([
    coursesWithBatches(),
    listNotices({ audience, page }),
  ]);
  return (
    <>
      <PageHeader
        title="Notices"
        description="Students see notices for everyone, their course and their batch in the portal."
        actions={
          <PostNoticeDialog
            courses={courses.map((c) => ({
              id: c.id,
              name: c.name,
              batches: c.batches.map((b) => ({ id: b.id, code: b.code })),
            }))}
          />
        }
      />
      <nav aria-label="Filter notices" className="mb-4 flex flex-wrap gap-2">
        {FILTERS.map((f) => {
          const active = (audience ?? "") === f.value;
          return (
            <Link
              key={f.value}
              href={f.value ? `/admin/notices?audience=${f.value}` : "/admin/notices"}
              aria-current={active ? "page" : undefined}
              className={cn(
                "rounded-full border px-3 py-1.5 text-sm",
                active
                  ? "border-primary bg-primary text-white"
                  : "border-line bg-white text-ink hover:border-primary-200",
              )}
            >
              {f.label}
            </Link>
          );
        })}
      </nav>
      <NoticeList notices={notices.rows.map(noticeView)} emptyText="No notices yet." />
      <div className="mt-4">
        <Pager page={notices.page} pages={notices.pageCount} query={{ audience }} />
      </div>
    </>
  );
}
