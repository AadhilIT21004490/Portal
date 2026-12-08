import { ExternalLink } from "lucide-react";
import { AssessmentCard, StatusTag } from "@/components/kit";
import { formatDateTime } from "@/lib/dates";
import type { PortalData } from "@/server/services/portal";
import { PortalFileList } from "./file-list";
import type { PortalLinks } from "./links";
import { SubmitWorkForm } from "./submit-work-form";

type Assessment = NonNullable<PortalData["enrolments"][number]["assessments"]>[number];

/**
 * FR-15.9: six module assessments: open the brief, submit files (a new
 * version until it is marked), see status, mark and feedback.
 */
export function PortalAssessments({ data, links }: { data: PortalData; links: PortalLinks }) {
  const withAssessments = data.enrolments.filter((e) => e.assessments);
  if (!withAssessments.length)
    return (
      <p className="rounded-2xl border border-dashed border-line bg-white px-4 py-10 text-center text-sm text-muted">
        You have no module assessments right now.
      </p>
    );
  return (
    <div className="grid gap-8">
      {withAssessments.map((e) => (
        <section key={e.id} aria-labelledby={`a-${e.id}`} className="grid gap-4">
          <h2 id={`a-${e.id}`} className="text-lg font-semibold text-primary">
            {e.course.name} <span className="font-normal text-muted">· {e.batch.code}</span>
          </h2>
          <ol className="grid gap-4 lg:grid-cols-2">
            {e.assessments!.map((a) => (
              <li key={a.id}>
                <ModuleCard a={a} canSubmit={links.canSubmit} />
              </li>
            ))}
          </ol>
        </section>
      ))}
    </div>
  );
}

function ModuleCard({ a, canSubmit }: { a: Assessment; canSubmit: boolean }) {
  const marked = a.status === "Marked";
  const cur = a.current;
  return (
    <div role="group" aria-label={`Module ${a.moduleNo}`}>
      <AssessmentCard
        moduleNo={a.moduleNo}
        title={a.title}
        dueDate={a.dueDate ?? undefined}
        totalMarks={a.totalMarks}
        status={a.status}
        mark={cur?.mark != null ? Number(cur.mark) : undefined}
        late={a.late}
      >
        {a.instructions && <p className="text-sm whitespace-pre-line">{a.instructions}</p>}
        {a.papers.length > 0 && (
          <div>
            <p className="mb-1 text-xs font-medium text-muted">Question paper</p>
            <PortalFileList files={a.papers} label={`Question paper for Module ${a.moduleNo}`} />
          </div>
        )}
        {a.onlineLink && (
          <a
            href={a.onlineLink}
            target="_blank"
            rel="noopener noreferrer"
            className="flex items-center gap-1 text-sm font-medium text-primary hover:underline"
          >
            <ExternalLink className="size-4" aria-hidden /> Open the online form
          </a>
        )}
        {marked && cur && (
          <div className="grid gap-2 rounded-xl border border-success/30 bg-success-50 px-3 py-2">
            <p className="text-sm font-semibold text-success">
              Mark: {cur.mark} / {a.totalMarks}
            </p>
            {cur.feedback && <p className="text-sm whitespace-pre-line">{cur.feedback}</p>}
            {cur.markedScripts.length > 0 && (
              <PortalFileList
                files={cur.markedScripts}
                label={`Marked script for Module ${a.moduleNo}`}
              />
            )}
          </div>
        )}
        {a.versions.length > 0 && (
          <details className="rounded-xl bg-page px-3 py-2">
            <summary className="cursor-pointer text-sm font-medium">
              Your submissions ({a.versions.length})
            </summary>
            <ol className="mt-2 grid gap-3">
              {a.versions.map((v) => (
                <li
                  key={v.id}
                  className="grid gap-1 border-t border-line pt-2 first:border-0 first:pt-0"
                >
                  <p className="flex flex-wrap items-center gap-2 text-sm">
                    <span className="font-medium">Version {v.version}</span>
                    <span className="text-muted">{formatDateTime(v.submittedAt)}</span>
                    {v.late && <StatusTag>Late</StatusTag>}
                    {v.byAcl && <StatusTag tone="neutral">Added by ACL</StatusTag>}
                  </p>
                  {v.note && <p className="text-sm text-muted">{v.note}</p>}
                  <PortalFileList files={v.files} label={`Files of version ${v.version}`} />
                </li>
              ))}
            </ol>
          </details>
        )}
        {canSubmit && !marked && (
          <details
            className="rounded-xl border border-primary-100 px-3 py-2"
            open={!a.versions.length}
          >
            <summary className="cursor-pointer text-sm font-medium text-primary">
              {a.versions.length ? "Submit a new version" : "Submit your work"}
            </summary>
            <div className="mt-3">
              <SubmitWorkForm
                assessmentId={a.id}
                moduleNo={a.moduleNo}
                resubmit={a.versions.length > 0}
              />
            </div>
          </details>
        )}
      </AssessmentCard>
    </div>
  );
}
