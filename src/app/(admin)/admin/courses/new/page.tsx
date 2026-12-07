import { PageHeader } from "@/components/layout/page-header";
import { requireAdmin } from "@/server/auth/guards";
import { createCourseAction } from "../actions";
import { CourseForm } from "../course-form";
import { EMPTY_COURSE } from "../form-values";

export const metadata = { title: "Add course" };

/** Add a course without code changes (FR-2.5). */
export default async function NewCoursePage() {
  await requireAdmin();
  return (
    <div className="max-w-3xl">
      <PageHeader
        title="Add course"
        description="It appears as a tile on the dashboard. Add its syllabus and batches next."
      />
      <CourseForm initial={EMPTY_COURSE} submitLabel="Add course" action={createCourseAction} />
    </div>
  );
}
