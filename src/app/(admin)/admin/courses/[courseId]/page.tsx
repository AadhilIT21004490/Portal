import Link from "next/link";
import { BookOpen, Layers, Plus, Settings } from "lucide-react";
import { BatchBox, CourseHero, type CourseTone } from "@/components/kit";
import { Button } from "@/components/ui/button";
import { BATCH_STATUS_LABELS, groupWord, workspaceSections } from "@/lib/courses";
import { formatClockTime } from "@/lib/dates";
import { formatMoney } from "@/lib/money";
import { requireAdmin } from "@/server/auth/guards";
import { listBatches } from "@/server/services/batches";
import { courseDeleteImpact, courseSummary } from "@/server/services/courses";
import { studentCountsByBatch } from "@/server/services/students";
import { syllabusCount } from "@/server/services/syllabus";
import { createBatchAction } from "../actions";
import { BatchDialog } from "../batch-dialog";
import { DeleteCourseButton } from "../delete-course";
import { newBatchValues, type BatchCourseInfo } from "../form-values";
import { loadCourse } from "../load";

export async function generateMetadata({ params }: { params: Promise<{ courseId: string }> }) {
  const { courseId } = await params;
  return { title: (await loadCourse(courseId)).name };
}

/** Course page: hero with summary boxes and one box per batch or session (FR-3.1, FR-3.2). */
export default async function CoursePage({ params }: { params: Promise<{ courseId: string }> }) {
  await requireAdmin();
  const { courseId } = await params;
  const course = await loadCourse(courseId);
  const [summary, batches, syllabusItems, impact] = await Promise.all([
    courseSummary(course),
    listBatches(course.id),
    syllabusCount(course.id),
    courseDeleteImpact(course.id),
  ]);
  const counts = await studentCountsByBatch(batches.map((b) => b.id));
  const isBatch = course.grouping === "batch";
  const firstSection = workspaceSections(course.grouping, course.hasAssessments)[0]!.slug;
  const Word = isBatch ? "Batch" : "Session";
  const info: BatchCourseInfo = {
    id: course.id,
    grouping: course.grouping,
    currency: course.currency,
    defaultFee: course.defaultFee.toString(),
    defaultPlan: course.defaultPlan,
    plansAllowed: course.plansAllowed,
    syllabusCount: syllabusItems,
  };

  return (
    <>
      <CourseHero
        name={course.name}
        code={course.code}
        tone={course.colour as CourseTone}
        kpis={[
          { label: isBatch ? "Batches" : "Sessions", value: summary.batchCount },
          { label: "Total students", value: summary.studentCount },
          { label: "Total fee", value: formatMoney(summary.totalFee, course.currency) },
          { label: "Paid", value: formatMoney(summary.paid, course.currency) },
          { label: "Outstanding", value: formatMoney(summary.outstanding, course.currency) },
        ]}
        actions={
          <>
            {isBatch && (
              <Button asChild variant="outline" size="sm" className="bg-white/90">
                <Link href={`/admin/courses/${course.id}/syllabus`}>
                  <BookOpen /> Syllabus ({syllabusItems})
                </Link>
              </Button>
            )}
            <Button asChild variant="outline" size="sm" className="bg-white/90">
              <Link href={`/admin/courses/${course.id}/settings`}>
                <Settings /> Course settings
              </Link>
            </Button>
            <DeleteCourseButton
              courseId={course.id}
              name={course.name}
              code={course.code}
              groupWord={course.grouping}
              impact={impact}
              size="sm"
              className="bg-white/90 text-danger hover:bg-white"
            />
          </>
        }
      />

      <div className="mt-8 mb-4 flex flex-wrap items-center justify-between gap-3">
        <h2 className="text-lg font-semibold text-primary">{isBatch ? "Batches" : "Sessions"}</h2>
        <BatchDialog
          course={info}
          values={newBatchValues(info)}
          title={`Add ${groupWord(course.grouping)} to ${course.name}`}
          submitLabel={`Add ${groupWord(course.grouping)}`}
          action={createBatchAction.bind(null, course.id)}
          trigger={
            <Button>
              <Plus /> Add {groupWord(course.grouping)}
            </Button>
          }
        />
      </div>

      {batches.length === 0 ? (
        <div className="flex flex-col items-center gap-2 rounded-2xl border border-dashed border-line bg-white px-4 py-12 text-center text-sm text-muted">
          <Layers className="size-6 text-primary-300" aria-hidden />
          No {groupWord(course.grouping, true)} yet. Add the first {Word.toLowerCase()} to start.
        </div>
      ) : (
        <div className="grid gap-4 tab:grid-cols-2 xl:grid-cols-3">
          {batches.map((b) => (
            <BatchBox
              key={b.id}
              href={`/admin/courses/${course.id}/${b.id}/${firstSection}`}
              code={b.code}
              status={BATCH_STATUS_LABELS[b.status]}
              startDate={b.startDate ?? undefined}
              endDate={b.endDate ?? undefined}
              classDays={b.classDays.join(", ") || undefined}
              classTime={
                b.classStartTime
                  ? [b.classStartTime, b.classEndTime]
                      .filter((t): t is string => !!t)
                      .map(formatClockTime)
                      .join(" – ")
                  : undefined
              }
              totalClasses={b.totalClasses ?? undefined}
              // Classes arrive in Phase 5; until then none are completed.
              classesCompleted={b.totalClasses ? 0 : undefined}
              studentCount={counts.get(b.id) ?? 0}
            />
          ))}
        </div>
      )}
    </>
  );
}
