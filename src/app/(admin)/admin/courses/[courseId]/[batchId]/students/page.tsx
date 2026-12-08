import { notFound } from "next/navigation";
import { requireAdmin } from "@/server/auth/guards";
import { loadBatch } from "../../../load";
import { Roster } from "../roster";

export const metadata = { title: "Students" };

/** FR-4.1: students in a batch. */
export default async function StudentsPage({
  params,
}: {
  params: Promise<{ courseId: string; batchId: string }>;
}) {
  await requireAdmin();
  const { courseId, batchId } = await params;
  const batch = await loadBatch(courseId, batchId);
  if (batch.course.grouping !== "batch") notFound();
  return <Roster batch={batch} />;
}
