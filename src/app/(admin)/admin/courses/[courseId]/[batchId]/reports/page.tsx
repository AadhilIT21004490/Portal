import Link from "next/link";
import { notFound } from "next/navigation";
import { ExportButton, KpiCard, ScoreProgress, StackTable, StatusTag } from "@/components/kit";
import { PageHeader } from "@/components/layout/page-header";
import { Card } from "@/components/ui/card";
import { formatDateTime } from "@/lib/dates";
import { MOCK_STATUS_LABEL, REPORT_DAYS_LABEL } from "@/lib/mocks";
import { requireAdmin } from "@/server/auth/guards";
import { sessionCandidates } from "@/server/services/mocks";
import { loadBatch } from "../../../load";
import { ReportBlock, ScoreButton, SharedTag } from "../../../mock-client";
import { mockData, type MockData } from "../../../mock-views";

export const metadata = { title: "Interview reports" };

interface Row {
  key: string;
  studentId: string;
  candidate: string;
  mock: MockData;
}

const GROUPS = [
  { id: "overdue", title: "Overdue", status: "Overdue", empty: "No overdue reports." },
  { id: "pending", title: "Pending", status: "Pending", empty: "No reports pending." },
  { id: "sent", title: "Sent", status: "Sent", empty: "No reports sent yet." },
] as const;

/**
 * FR-10.4, FR-10.7: report status per mock (Sent, Pending within 3 days,
 * Overdue after), report upload, score sheets and score progress.
 */
export default async function ReportsPage({
  params,
}: {
  params: Promise<{ courseId: string; batchId: string }>;
}) {
  await requireAdmin();
  const { courseId, batchId } = await params;
  const batch = await loadBatch(courseId, batchId);
  if (batch.course.grouping !== "session") notFound();
  const candidates = await sessionCandidates(batch.id);
  const rows: Row[] = candidates.flatMap((c) =>
    c.mocks.map((m) => ({
      key: m.id,
      studentId: c.studentId,
      candidate: c.name,
      mock: mockData(m),
    })),
  );
  const count = (s: string) => rows.filter((r) => r.mock.reportStatus === s).length;
  const notDue = rows.filter((r) => !r.mock.reportStatus);

  const columns = [
    {
      key: "candidate",
      header: "Candidate",
      primary: true,
      avatar: (r: Row) => r.candidate,
      sort: (r: Row) => r.candidate,
      cell: (r: Row) => (
        <Link
          href={`/admin/students/${r.studentId}`}
          className="font-medium text-primary hover:underline"
        >
          {r.candidate}
        </Link>
      ),
    },
    { key: "mock", header: "Mock", cell: (r: Row) => `Mock ${r.mock.number}` },
    {
      key: "date",
      header: "Date (Sri Lanka)",
      sort: (r: Row) => (r.mock.startsAt ? new Date(r.mock.startsAt) : null),
      cell: (r: Row) => (r.mock.startsAt ? formatDateTime(r.mock.startsAt) : "Not set"),
    },
    {
      key: "status",
      header: "Mock status",
      cell: (r: Row) => <StatusTag>{MOCK_STATUS_LABEL[r.mock.status]}</StatusTag>,
    },
    {
      key: "report",
      header: "Report",
      cell: (r: Row) => (
        <div className="min-w-56">
          <ReportBlock mockId={r.mock.id} label={`Mock ${r.mock.number}`} report={r.mock.report} />
        </div>
      ),
    },
    {
      key: "score",
      header: "Score sheet",
      cell: (r: Row) => (
        <span className="inline-flex flex-wrap items-center gap-2">
          <ScoreButton
            mockId={r.mock.id}
            label={`Mock ${r.mock.number} · ${r.candidate}`}
            score={r.mock.score}
          />
          <SharedTag score={r.mock.score} />
        </span>
      ),
    },
  ];

  const scored = candidates
    .map((c) => ({
      c,
      mocks: c.mocks.flatMap((m) => (m.score ? [{ number: m.number, score: m.score }] : [])),
    }))
    .filter((x) => x.mocks.length);

  return (
    <>
      <PageHeader
        title="Interview reports"
        description={`Uploading a report marks it Sent and tells the candidate. Unsent reports are Pending for ${REPORT_DAYS_LABEL} after the mock, then Overdue.`}
        actions={<ExportButton table="mock-reports" query={{ batch: batch.id }} />}
      />
      <div className="mb-6 grid grid-cols-3 gap-3">
        <KpiCard
          label="Overdue"
          value={count("Overdue")}
          tone={count("Overdue") ? "danger" : "default"}
        />
        <KpiCard label="Pending" value={count("Pending")} />
        <KpiCard label="Sent" value={count("Sent")} tone="success" />
      </div>
      <div className="grid gap-8">
        {GROUPS.map((g) => {
          const list = rows.filter((r) => r.mock.reportStatus === g.status);
          return (
            <section key={g.id} id={g.id} aria-labelledby={`${g.id}-h`} className="scroll-mt-20">
              <StackTable
                titleId={`${g.id}-h`}
                title={
                  <span className="flex items-center gap-2">
                    <StatusTag>{g.title}</StatusTag> {list.length} report
                    {list.length === 1 ? "" : "s"}
                  </span>
                }
                caption={`${g.title} reports`}
                columns={columns}
                rows={list}
                rowKey={(r) => r.key}
                emptyText={g.empty}
              />
            </section>
          );
        })}
        {notDue.length > 0 && (
          <section aria-labelledby="later-h">
            <StackTable
              titleId="later-h"
              title={`Not due yet, cancelled or no-show (${notDue.length})`}
              caption="Mocks with no report due"
              columns={columns}
              rows={notDue}
              rowKey={(r) => r.key}
            />
          </section>
        )}
        <section aria-labelledby="progress-h">
          <h2 id="progress-h" className="mb-3 text-base font-semibold">
            Score progress
          </h2>
          {scored.length === 0 ? (
            <p className="text-sm text-muted">No score sheets yet.</p>
          ) : (
            <div className="grid gap-4 lg:grid-cols-2">
              {scored.map(({ c, mocks }) => (
                <Card key={c.enrolmentId}>
                  <h3 className="mb-2 font-semibold">{c.name}</h3>
                  <ScoreProgress mocks={mocks} caption={`Score progress of ${c.name}`} />
                </Card>
              ))}
            </div>
          )}
        </section>
      </div>
    </>
  );
}
