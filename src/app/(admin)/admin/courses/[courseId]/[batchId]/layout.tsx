import Link from "next/link";
import { ArrowLeft, CalendarDays } from "lucide-react";
import { StatusTag } from "@/components/kit";
import { BATCH_STATUS_LABELS, groupWord, workspaceSections } from "@/lib/courses";
import { formatDay } from "@/lib/dates";
import { cn } from "@/lib/cn";
import { requireAdmin } from "@/server/auth/guards";
import { listBatches } from "@/server/services/batches";
import { loadBatch } from "../../load";
import { WorkspaceNav } from "./workspace-nav";

/**
 * Batch or session workspace (spec A2 intro, B2): header with the course's other
 * batches, then the section tabs.
 */
export default async function WorkspaceLayout({
  params,
  children,
}: {
  params: Promise<{ courseId: string; batchId: string }>;
  children: React.ReactNode;
}) {
  await requireAdmin();
  const { courseId, batchId } = await params;
  const batch = await loadBatch(courseId, batchId);
  const { course } = batch;
  const others = (await listBatches(course.id)).filter((b) => b.id !== batch.id);
  const base = `/admin/courses/${course.id}/${batch.id}`;
  const sections = workspaceSections(course.grouping, course.hasAssessments);
  const dates =
    batch.startDate || batch.endDate
      ? `${batch.startDate ? formatDay(batch.startDate) : "Start not set"} – ${batch.endDate ? formatDay(batch.endDate) : "End not set"}`
      : null;

  return (
    <div className="flex min-w-0 flex-col gap-5">
      <header>
        <Link
          href={`/admin/courses/${course.id}`}
          className="mb-2 inline-flex items-center gap-1 text-sm text-muted hover:text-primary"
        >
          <ArrowLeft className="size-4" aria-hidden /> {course.name}
        </Link>
        <div className="flex flex-wrap items-center gap-3">
          <h1 className="text-2xl font-semibold text-primary">{batch.code}</h1>
          <StatusTag>{BATCH_STATUS_LABELS[batch.status]}</StatusTag>
        </div>
        <div className="mt-1 flex flex-wrap items-center gap-x-5 gap-y-2 text-sm text-muted">
          {dates && (
            <p className="flex items-center gap-1.5">
              <CalendarDays className="size-4 text-primary-400" aria-hidden /> {dates}
            </p>
          )}
          {others.length > 0 && (
            <nav
              aria-label={`Other ${groupWord(course.grouping, true)}`}
              className="flex flex-wrap items-center gap-1.5"
            >
              <span>Other {groupWord(course.grouping, true)}:</span>
              {others.map((b) => (
                <Link
                  key={b.id}
                  href={`/admin/courses/${course.id}/${b.id}/${sections[0]!.slug}`}
                  className={cn(
                    "rounded-full border bg-white px-2.5 py-0.5 text-xs font-medium hover:border-primary-200 hover:text-primary",
                    b.status === "running" ? "border-accent-200 text-accent-700" : "border-line",
                  )}
                  title={BATCH_STATUS_LABELS[b.status]}
                >
                  {b.code}
                </Link>
              ))}
            </nav>
          )}
        </div>
      </header>

      <WorkspaceNav base={base} sections={sections} />
      <section className="min-w-0">{children}</section>
    </div>
  );
}
