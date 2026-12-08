import Link from "next/link";
import { notFound } from "next/navigation";
import { KpiCard } from "@/components/kit";
import { PageHeader } from "@/components/layout/page-header";
import { Card } from "@/components/ui/card";
import { TIME_ZONES } from "@/lib/registration";
import { requireAdmin } from "@/server/auth/guards";
import { sessionCandidates } from "@/server/services/mocks";
import { loadBatch } from "../../../load";
import { CandidateMaterials, MockSlotCard } from "../../../mock-client";
import { mockSlots } from "../../../mock-views";

export const metadata = { title: "Interview schedule" };

/**
 * FR-10.3, FR-10.5: every candidate's Mock 1/2/3 with date and time (Sri
 * Lanka and the candidate's zone), type, interviewer, status, Teams link,
 * interview files and report, plus study materials per candidate.
 */
export default async function SchedulePage({
  params,
}: {
  params: Promise<{ courseId: string; batchId: string }>;
}) {
  await requireAdmin();
  const { courseId, batchId } = await params;
  const batch = await loadBatch(courseId, batchId);
  if (batch.course.grouping !== "session") notFound();
  const candidates = await sessionCandidates(batch.id);
  const slots = candidates.flatMap((c) => mockSlots(c));
  const booked = slots.filter((s) => s.mock).length;
  const done = slots.filter((s) => s.mock?.status === "completed").length;
  const zoneLabel = (z: string | null) =>
    z ? (TIME_ZONES.find((t) => t.value === z)?.label ?? z) : "Sri Lanka (not set)";

  return (
    <>
      <PageHeader
        title="Interview schedule"
        description="Book each candidate's mocks. Times are Sri Lanka time; candidates also see their own time zone."
      />
      <div className="mb-6 grid grid-cols-2 gap-3 tab:grid-cols-3">
        <KpiCard label="Mocks bought" value={slots.length} />
        <KpiCard label="Booked" value={`${booked} of ${slots.length}`} />
        <KpiCard label="Completed" value={done} className="col-span-2 tab:col-span-1" />
      </div>
      {candidates.length === 0 && (
        <p className="rounded-2xl border border-dashed border-line bg-white px-4 py-12 text-center text-sm text-muted">
          No candidates yet. Approve a registration or add one in Candidate details.
        </p>
      )}
      <div className="grid gap-5">
        {candidates.map((c) => (
          <Card key={c.enrolmentId} className="grid gap-4">
            <section aria-label={c.name} className="grid gap-4">
              <div className="flex flex-wrap items-start justify-between gap-2">
                <div>
                  <h2 className="text-lg font-semibold">
                    <Link
                      href={`/admin/students/${c.studentId}`}
                      className="text-primary hover:underline"
                    >
                      {c.name}
                    </Link>
                  </h2>
                  <p className="text-sm text-muted">
                    {[
                      c.targetRole,
                      c.experienceYears != null && `${c.experienceYears} years' experience`,
                      `Time zone: ${zoneLabel(c.timezone)}`,
                    ]
                      .filter(Boolean)
                      .join(" · ")}
                  </p>
                </div>
                <p className="text-sm font-medium">
                  {c.mockPackage} mock{c.mockPackage === 1 ? "" : "s"} bought
                </p>
              </div>
              {c.mockPackage === 0 ? (
                <p className="text-sm text-muted">
                  No package set. Set it in the candidate&rsquo;s fee and plan.
                </p>
              ) : (
                <div className="grid gap-4 lg:grid-cols-3">
                  {mockSlots(c).map((s) => (
                    <MockSlotCard key={s.number} slot={s} />
                  ))}
                </div>
              )}
              <details className="rounded-xl bg-page px-4 py-3">
                <summary className="cursor-pointer text-sm font-medium">
                  Study materials ({c.materials.length})
                </summary>
                <div className="mt-3">
                  <CandidateMaterials
                    enrolmentId={c.enrolmentId}
                    name={c.name}
                    files={c.materials}
                  />
                </div>
              </details>
            </section>
          </Card>
        ))}
      </div>
    </>
  );
}
