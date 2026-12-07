import { redirect } from "next/navigation";
import { workspaceSections } from "@/lib/courses";
import { requireAdmin } from "@/server/auth/guards";
import { loadBatch } from "../../load";

/** The workspace opens on its first section (Student details or Candidate details). */
export default async function WorkspaceIndex({
  params,
}: {
  params: Promise<{ courseId: string; batchId: string }>;
}) {
  await requireAdmin();
  const { courseId, batchId } = await params;
  const { course } = await loadBatch(courseId, batchId);
  const first = workspaceSections(course.grouping, course.hasAssessments)[0]!;
  redirect(`/admin/courses/${courseId}/${batchId}/${first.slug}`);
}
