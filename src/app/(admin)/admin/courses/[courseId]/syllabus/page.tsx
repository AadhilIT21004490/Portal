import Link from "next/link";
import { notFound } from "next/navigation";
import { ArrowLeft } from "lucide-react";
import { PageHeader } from "@/components/layout/page-header";
import { requireAdmin } from "@/server/auth/guards";
import { listSyllabus, nextSyllabusNumber } from "@/server/services/syllabus";
import { loadCourse } from "../../load";
import { AddTopicButtons, SyllabusList } from "./syllabus-client";

export const metadata = { title: "Syllabus" };

/** Per-course syllabus with pre-uploaded materials per class number (FR-3.4, FR-5.2). */
export default async function SyllabusPage({ params }: { params: Promise<{ courseId: string }> }) {
  await requireAdmin();
  const { courseId } = await params;
  const course = await loadCourse(courseId);
  if (course.grouping !== "batch") notFound();
  const [items, next] = await Promise.all([listSyllabus(course.id), nextSyllabusNumber(course.id)]);
  return (
    <>
      <Link
        href={`/admin/courses/${course.id}`}
        className="mb-3 inline-flex items-center gap-1 text-sm text-muted hover:text-primary"
      >
        <ArrowLeft className="size-4" aria-hidden /> {course.name}
      </Link>
      <PageHeader
        title="Syllabus"
        description="Class numbers and topics pre-fill the class calendar of new batches. Files added here are ready for every batch's class of the same number."
        actions={<AddTopicButtons courseId={course.id} nextNumber={next} />}
      />
      <SyllabusList
        courseId={course.id}
        items={items.map((i) => ({
          id: i.id,
          number: i.number,
          topic: i.topic,
          materials: i.materials.map((m) => ({ id: m.id, name: m.name, size: m.size })),
        }))}
      />
    </>
  );
}
