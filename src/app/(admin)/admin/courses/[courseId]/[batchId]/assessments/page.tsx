import Link from "next/link";
import { notFound } from "next/navigation";
import { ExportButton, KpiCard, StackTable, type StackColumn } from "@/components/kit";
import { PageHeader } from "@/components/layout/page-header";
import { requireAdmin } from "@/server/auth/guards";
import { batchAssessmentGrid, ensureAssessments } from "@/server/services/assessments";
import { loadBatch } from "../../../load";
import { AssessmentAdminCard, WorkCell } from "../../../assessment-client";
import { assessmentData, cellData, type CellData } from "../../../assessment-views";

export const metadata = { title: "Assessments" };

interface Row {
  enrolmentId: string;
  studentId: string;
  name: string;
  cells: CellData[];
}

/**
 * FR-11.1 to FR-11.3: six module assessments of an Advanced QS'ing batch, and
 * every student's status per module (Not submitted, Submitted, Marked,
 * Overdue) with late flags, versions, marks and feedback.
 */
export default async function AssessmentsPage({
  params,
}: {
  params: Promise<{ courseId: string; batchId: string }>;
}) {
  const ctx = await requireAdmin();
  const { courseId, batchId } = await params;
  const batch = await loadBatch(courseId, batchId);
  if (batch.course.grouping !== "batch" || !batch.course.hasAssessments) notFound();
  await ensureAssessments(ctx.db, batch.id);
  const grid = await batchAssessmentGrid(batch.id);
  const assessments = grid.assessments.map(assessmentData);
  const rows: Row[] = grid.students.map((s) => ({
    enrolmentId: s.enrolmentId,
    studentId: s.studentId,
    name: s.name,
    cells: s.cells.map(cellData),
  }));
  const all = rows.flatMap((r) => r.cells);
  const count = (status: string) => all.filter((c) => c.status === status).length;

  const columns: StackColumn<Row>[] = [
    {
      key: "name",
      header: "Student",
      primary: true,
      avatar: (r) => r.name,
      sort: (r) => r.name,
      cell: (r) => (
        <Link
          href={`/admin/students/${r.studentId}`}
          className="font-medium text-primary hover:underline"
        >
          {r.name}
        </Link>
      ),
    },
    ...assessments.map((a, i) => ({
      key: a.id,
      header: `Module ${a.moduleNo}`,
      cell: (r: Row) => (
        <WorkCell student={{ enrolmentId: r.enrolmentId, name: r.name }} a={a} cell={r.cells[i]!} />
      ),
    })),
  ];

  return (
    <>
      <PageHeader
        title="Assessments"
        description="Six module assessments. Students submit in the portal and can send a new version until it is marked."
        actions={<ExportButton table="assessments" query={{ batch: batch.id }} />}
      />
      <div className="mb-6 grid grid-cols-2 gap-3 tab:grid-cols-4">
        <KpiCard
          label="To mark"
          value={count("Submitted")}
          tone={count("Submitted") ? "accent" : "default"}
        />
        <KpiCard label="Marked" value={count("Marked")} tone="success" />
        <KpiCard
          label="Overdue"
          value={count("Overdue")}
          tone={count("Overdue") ? "danger" : "default"}
        />
        <KpiCard label="Late submissions" value={all.filter((c) => c.late).length} />
      </div>
      <h2 className="mb-3 text-base font-semibold">Modules</h2>
      <div className="mb-8 grid gap-4 tab:grid-cols-2 xl:grid-cols-3">
        {assessments.map((a) => (
          <AssessmentAdminCard key={a.id} a={a} />
        ))}
      </div>
      <StackTable
        title="Students"
        caption={`Assessment status in ${batch.code}`}
        columns={columns}
        rows={rows}
        rowKey={(r) => r.enrolmentId}
        emptyText="No students in this batch yet."
      />
    </>
  );
}
