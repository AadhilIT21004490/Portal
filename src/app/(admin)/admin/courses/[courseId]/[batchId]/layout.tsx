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
 * Batch or session workspace (spec A2 intro, B2): header, section sidebar and
 * the course's other batches below it.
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
        {dates && (
          <p className="mt-1 flex items-center gap-1.5 text-sm text-muted">
            <CalendarDays className="size-4 text-primary-400" aria-hidden /> {dates}
          </p>
        )}
      </header>

      <div className="flex min-w-0 flex-col gap-5 xl:flex-row xl:gap-8">
        <aside className="grid min-w-0 content-start gap-6 xl:sticky xl:top-20 xl:self-start">
          <WorkspaceNav base={base} sections={sections} />
          {others.length > 0 && (
            <div className="hidden xl:block">
              <h2 className="mb-2 px-3 text-xs font-semibold tracking-wide text-muted uppercase">
                Other {groupWord(course.grouping, true)}
              </h2>
              <ul className="grid gap-0.5">
                {others.map((b) => (
                  <li key={b.id}>
                    <Link
                      href={`/admin/courses/${course.id}/${b.id}/${sections[0]!.slug}`}
                      className="flex items-center justify-between gap-2 rounded-lg px-3 py-1.5 text-sm hover:bg-white"
                    >
                      <span className="truncate">{b.code}</span>
                      <span
                        className={cn(
                          "text-xs",
                          b.status === "running" ? "text-accent-700" : "text-muted",
                        )}
                      >
                        {BATCH_STATUS_LABELS[b.status]}
                      </span>
                    </Link>
                  </li>
                ))}
              </ul>
            </div>
          )}
        </aside>
        <section className="min-w-0 flex-1">{children}</section>
      </div>
    </div>
  );
}
