import { Pager } from "@/components/kit";
import { PageHeader } from "@/components/layout/page-header";
import { groupWord } from "@/lib/courses";
import { requireAdmin } from "@/server/auth/guards";
import { listNotices } from "@/server/services/notices";
import { NoticeList, PostNoticeDialog } from "../../../../notices/notices-client";
import { noticeView } from "../../../../notices/views";
import { loadBatch } from "../../../load";

export const metadata = { title: "Notices" };

/** Notices this batch's students see: their batch's, their course's and everyone's (FR-9.1, FR-9.2). */
export default async function BatchNoticesPage({
  params,
  searchParams,
}: {
  params: Promise<{ courseId: string; batchId: string }>;
  searchParams: Promise<{ page?: string }>;
}) {
  await requireAdmin();
  const { courseId, batchId } = await params;
  const page = Math.max(1, Number((await searchParams).page) || 1);
  const batch = await loadBatch(courseId, batchId);
  const { course } = batch;
  const notices = await listNotices({ forBatch: { courseId: course.id, batchId: batch.id }, page });
  const word = groupWord(course.grouping);
  return (
    <>
      <PageHeader
        title="Notices"
        description={`What this ${word}'s students see: notices to the ${word}, to ${course.name} and to everyone.`}
        actions={
          <PostNoticeDialog
            courses={[]}
            fixed={{
              courseId: course.id,
              batchId: batch.id,
              batchLabel: batch.code,
              courseName: course.name,
              word,
              words: groupWord(course.grouping, true),
            }}
          />
        }
      />
      <NoticeList
        notices={notices.rows.map(noticeView)}
        emptyText={`No notices for this ${word} yet.`}
      />
      <div className="mt-4">
        <Pager page={notices.page} pages={notices.pageCount} />
      </div>
    </>
  );
}
