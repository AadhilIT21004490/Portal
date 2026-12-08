import Link from "next/link";
import { ArrowLeft } from "lucide-react";
import { PageHeader } from "@/components/layout/page-header";
import { Card, CardTitle } from "@/components/ui/card";
import { requireAdmin } from "@/server/auth/guards";
import { courseDeleteImpact, courseSummary } from "@/server/services/courses";
import { updateCourseAction } from "../../actions";
import { CourseForm } from "../../course-form";
import { DeleteCourseButton } from "../../delete-course";
import { courseFormValues, loadCourse } from "../../load";

export const metadata = { title: "Course settings" };

export default async function CourseSettingsPage({
  params,
}: {
  params: Promise<{ courseId: string }>;
}) {
  await requireAdmin();
  const { courseId } = await params;
  const course = await loadCourse(courseId);
  const [{ batchCount }, impact] = await Promise.all([
    courseSummary(course),
    courseDeleteImpact(course.id),
  ]);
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
        <CardTitle>Delete course</CardTitle>
        <p className="text-sm text-muted">
          Removes the course with its {course.grouping === "batch" ? "batches" : "sessions"},
          students&apos; enrolments and pending applications. Records are archived, not erased, and
          the course code can then be used again.
        </p>
        <DeleteCourseButton
          courseId={course.id}
          name={course.name}
          code={course.code}
          groupWord={course.grouping}
          impact={impact}
          className="justify-self-start border-danger/40 text-danger hover:bg-danger-50"
        />
      </Card>
    </div>
  );
}
