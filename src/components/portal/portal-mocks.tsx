import { FileText } from "lucide-react";
import { MockCard, ScoreProgress, TeamsLinkBox } from "@/components/kit";
import { Card } from "@/components/ui/card";
import { MOCK_STATUS_LABEL, SCORE_CRITERIA, SCORE_MAX_TOTAL, VERDICT_LABEL } from "@/lib/mocks";
import type { PortalData } from "@/server/services/portal";
import { PortalFileList } from "./file-list";

type Slot = NonNullable<PortalData["enrolments"][number]["mocks"]>[number];

/**
 * FR-15.8: Mock 1/2/3 with date and time (Sri Lanka and the candidate's own
 * zone), Teams link, the report once sent, the score sheet ACL shares, and
 * study materials.
 */
export function PortalMocks({ data }: { data: PortalData }) {
  const withMocks = data.enrolments.filter((e) => e.mocks);
  if (!withMocks.length)
    return (
      <p className="rounded-2xl border border-dashed border-line bg-white px-4 py-10 text-center text-sm text-muted">
        You have no mock interviews right now.
      </p>
    );
  const zone = data.student.timezone ?? undefined;
  return (
    <div className="grid gap-8">
      {withMocks.map((e) => {
        const scored = e.mocks!.flatMap((s) =>
          s.mock?.score ? [{ number: s.number, score: s.mock.score }] : [],
        );
        return (
          <section key={e.id} aria-labelledby={`m-${e.id}`} className="grid gap-4">
            <div>
              <h2 id={`m-${e.id}`} className="text-lg font-semibold text-primary">
                {e.course.name} <span className="font-normal text-muted">· {e.batch.code}</span>
              </h2>
              <p className="text-sm text-muted">
                {e.mockPackage} mock{e.mockPackage === 1 ? "" : "s"} in your package
              </p>
            </div>
            <ol className="grid gap-4 lg:grid-cols-3">
              {e.mocks!.map((s) => (
                <li key={s.number}>
                  <MockSlot slot={s} zone={zone} />
                </li>
              ))}
            </ol>
            {scored.length > 1 && (
              <Card>
                <h3 className="mb-2 font-semibold">Your progress</h3>
                <ScoreProgress mocks={scored} caption="Your scores across your mocks" />
              </Card>
            )}
            <Card>
              <h3 className="mb-2 font-semibold">Study materials</h3>
              {e.materials!.length ? (
                <PortalFileList files={e.materials!} label="Study materials" />
              ) : (
                <p className="text-sm text-muted">ACL will add study materials here.</p>
              )}
            </Card>
          </section>
        );
      })}
    </div>
  );
}

function MockSlot({ slot, zone }: { slot: Slot; zone?: string }) {
  const m = slot.mock;
  if (!m)
    return (
      <article
        aria-label={`Mock ${slot.number}`}
        className="grid gap-2 rounded-2xl border border-dashed border-line bg-white p-5"
      >
        <h3 className="text-base font-semibold text-primary">Mock {slot.number}</h3>
        <p className="text-sm text-muted">Not booked yet. ACL will send you the date and time.</p>
      </article>
    );
  return (
    <div aria-label={`Mock ${slot.number}`} role="group">
      <MockCard
        number={slot.number as 1 | 2 | 3}
        startsAt={m.startsAt}
        candidateTimeZone={zone}
        kind={m.kind ?? undefined}
        interviewer={m.interviewer ?? undefined}
        status={MOCK_STATUS_LABEL[m.status]}
        reportStatus={m.report ? "Sent" : undefined}
      >
        {m.status === "scheduled" && m.state !== "done" && <TeamsLinkBox url={m.teamsLink} />}
        {m.report ? (
          <div className="rounded-xl border border-success/30 bg-success-50 px-3 py-2">
            <p className="mb-1 flex items-center gap-1.5 text-sm font-medium text-success">
              <FileText className="size-4" aria-hidden /> Your report
            </p>
            <PortalFileList files={[m.report]} label={`Report for Mock ${slot.number}`} />
          </div>
        ) : (
          m.state === "done" &&
          m.status !== "cancelled" && (
            <p className="text-sm text-muted">Your report will appear here within 3 days.</p>
          )
        )}
        {m.score && (
          <section
            aria-label={`Score sheet for Mock ${slot.number}`}
            className="grid gap-2 border-t border-line pt-3"
          >
            <p className="flex items-baseline justify-between text-sm font-semibold">
              Score sheet
              <span className="tabular-nums">
                {m.score.total} / {SCORE_MAX_TOTAL}
              </span>
            </p>
            <dl className="grid gap-1 text-sm">
              {SCORE_CRITERIA.map((c) => (
                <div key={c.key} className="flex justify-between gap-2">
                  <dt className="text-muted">{c.label}</dt>
                  <dd className="font-medium tabular-nums">{m.score![c.key]} / 10</dd>
                </div>
              ))}
            </dl>
            {m.score.verdict && (
              <p className="text-sm">
                <span className="text-muted">Recommendation: </span>
                <span className="font-semibold">{VERDICT_LABEL[m.score.verdict]}</span>
              </p>
            )}
            {m.score.strengths && (
              <p className="text-sm whitespace-pre-line">
                <span className="block text-xs font-medium text-muted">Strengths</span>
                {m.score.strengths}
              </p>
            )}
            {m.score.improve && (
              <p className="text-sm whitespace-pre-line">
                <span className="block text-xs font-medium text-muted">Areas to improve</span>
                {m.score.improve}
              </p>
            )}
          </section>
        )}
      </MockCard>
    </div>
  );
}
