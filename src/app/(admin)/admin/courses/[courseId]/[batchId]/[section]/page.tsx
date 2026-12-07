import { notFound } from "next/navigation";
import { PagePlaceholder } from "@/components/layout/page-placeholder";
import { workspaceSections } from "@/lib/courses";
import { requireAdmin } from "@/server/auth/guards";
import { loadBatch } from "../../../load";

/**
 * Workspace sections that later phases build. Each phase replaces its section
 * with a static route folder, which takes precedence over this one.
 */
export default async function WorkspaceSectionPage({
  params,
}: {
  params: Promise<{ courseId: string; batchId: string; section: string }>;
}) {
  await requireAdmin();
  const { courseId, batchId, section } = await params;
  const { course } = await loadBatch(courseId, batchId);
  const s = workspaceSections(course.grouping, course.hasAssessments).find(
    (x) => x.slug === section,
  );
  if (!s) notFound();
  return <PagePlaceholder title={s.label} phase={s.phase} requirements={s.requirements} />;
}
