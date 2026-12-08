import { notFound } from "next/navigation";
import { requireAdmin } from "@/server/auth/guards";
import { loadBatch } from "../../../load";
import { Roster } from "../roster";

export const metadata = { title: "Candidates" };

/** FR-10.2: candidates in a Mock Interview session. */
export default async function CandidatesPage({
  params,
}: {
  params: Promise<{ courseId: string; batchId: string }>;
}) {
  await requireAdmin();
  const { courseId, batchId } = await params;
  const batch = await loadBatch(courseId, batchId);
  if (batch.course.grouping !== "session") notFound();
  return <Roster batch={batch} />;
}
