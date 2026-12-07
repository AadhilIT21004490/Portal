import Link from "next/link";
import { ArrowLeft } from "lucide-react";
import { PageHeader } from "@/components/layout/page-header";
import { Card, CardTitle } from "@/components/ui/card";
import { requireAdmin } from "@/server/auth/guards";
import { courseSummary } from "@/server/services/courses";
import { updateCourseAction } from "../../actions";
import { CourseForm } from "../../course-form";
import { courseFormValues, loadCourse } from "../../load";
import { ArchiveCourseButton } from "./archive-course";

export const metadata = { title: "Course settings" };

export default async function CourseSettingsPage({
  params,
}: {
  params: Promise<{ courseId: string }>;
}) {
  await requireAdmin();
  const { courseId } = await params;
  const course = await loadCourse(courseId);
  const { batchCount } = await courseSummary(course);
  return (
    <div className="max-w-3xl">
      <Link
        href={`/admin/courses/${course.id}`}
        className="mb-3 inline-flex items-center gap-1 text-sm text-muted hover:text-primary"
      >
        <ArrowLeft className="size-4" aria-hidden /> {course.name}
      </Link>
      <PageHeader title="Course settings" description="Changes are recorded in the audit log." />
      <CourseForm
        initial={courseFormValues(course)}
        submitLabel="Save course"
        kindLocked={batchCount > 0}
        action={updateCourseAction.bind(null, course.id)}
      />
      <Card className="mt-8 grid gap-3 border-danger-50">
        <CardTitle>Archive course</CardTitle>
        <p className="text-sm text-muted">
          Hides the course from the dashboard. Nothing is deleted, and the audit log keeps its
          history. Archive its {course.grouping === "batch" ? "batches" : "sessions"} first.
        </p>
        <ArchiveCourseButton courseId={course.id} name={course.name} disabled={batchCount > 0} />
      </Card>
    </div>
  );
}
