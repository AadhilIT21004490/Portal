import Link from "next/link";
import { Eye } from "lucide-react";
import { PageHeader } from "@/components/layout/page-header";
import { Button } from "@/components/ui/button";
import { requireAdmin } from "@/server/auth/guards";
import { batchStudents } from "@/server/services/students";
import { loadBatch } from "../../../load";

export const metadata = { title: "Student portal preview" };

/** FR-18.1: open any student's portal read-only from the batch. */
export default async function BatchPreviewPage({
  params,
}: {
  params: Promise<{ courseId: string; batchId: string }>;
}) {
  await requireAdmin();
  const { courseId, batchId } = await params;
  const batch = await loadBatch(courseId, batchId);
  const { rows } = await batchStudents(batch.id);
  return (
    <>
      <PageHeader
        title="Student portal preview"
        description="See exactly what a student sees. The preview is read-only."
      />
      {rows.length ? (
        <ul className="grid gap-2 tab:grid-cols-2">
          {rows.map((r) => (
            <li
              key={r.enrolmentId}
              className="flex items-center justify-between gap-3 rounded-xl border border-line bg-white px-4 py-3"
            >
              <span className="min-w-0">
                <span className="block truncate font-medium">{r.name}</span>
                <span className="block truncate text-xs text-muted">{r.email}</span>
              </span>
              <Button asChild variant="outline" size="sm">
                <Link href={`/admin/students/${r.studentId}/portal`}>
                  <Eye /> View as student
                  <span className="sr-only">: {r.name}</span>
                </Link>
              </Button>
            </li>
          ))}
        </ul>
      ) : (
        <p className="rounded-2xl border border-dashed border-line bg-white px-4 py-10 text-center text-sm text-muted">
          No students in this batch yet.
        </p>
      )}
    </>
  );
}
