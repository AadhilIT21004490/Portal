"use client";

import * as React from "react";
import { useRouter } from "next/navigation";
import { CalendarPlus, ClipboardList, Pencil, Trash2 } from "lucide-react";
import {
  ConfirmDialog,
  FileChip,
  FormDialog,
  MockCard,
  StatusTag,
  TeamsLinkBox,
  toast,
} from "@/components/kit";
import { Button } from "@/components/ui/button";
import { Checkbox } from "@/components/ui/checkbox";
import { Field } from "@/components/ui/field";
import { SelectField } from "@/components/ui/select-field";
import { TextareaField } from "@/components/ui/textarea-field";
import { FileUploader } from "@/components/upload/file-uploader";
import type { ActionResult } from "@/lib/action-result";
import {
  MOCK_KINDS,
  MOCK_STATUS_LABEL,
  MOCK_STATUSES,
  SCORE_CRITERIA,
  SCORE_MAX_TOTAL,
  VERDICT_LABEL,
  VERDICTS,
} from "@/lib/mocks";
import {
  archiveCandidateMaterialAction,
  archiveMockAction,
  archiveMockFileAction,
  mockFilesChangedAction,
  saveMockAction,
  saveScoreAction,
} from "./mock-actions";
import type { MockData, MockSlotData, ScoreData } from "./mock-views";

/** Mock Interview admin components (FR-10.3 to FR-10.7). */

function check(r: ActionResult) {
  if (!r.ok) {
    const fields = Object.values(r.fieldErrors ?? {});
    throw new Error(fields.length ? fields.join(" · ") : r.error);
  }
  toast.success(r.message ?? "Saved");
}

function useRefresh() {
  const router = useRouter();
  return async () => {
    await mockFilesChangedAction();
    router.refresh();
  };
}

/** One mock slot on the Interview schedule: book it, or show and edit it with its files. */
export function MockSlotCard({
  slot,
  defaultTeamsLink,
}: {
  slot: MockSlotData;
  defaultTeamsLink?: string;
}) {
  const router = useRouter();
  const refresh = useRefresh();
  const [dialog, setDialog] = React.useState<"edit" | "remove" | null>(null);
  const label = `Mock ${slot.number}`;
  const m = slot.mock;

  const editDialog = (
    <MockDialog
      slot={slot}
      open={dialog === "edit"}
      onOpenChange={(o) => setDialog(o ? "edit" : null)}
      defaultTeamsLink={defaultTeamsLink}
    />
  );

  if (!m)
    return (
      <article
        aria-label={`${label} for ${slot.candidate}`}
        className="flex flex-col items-start gap-3 rounded-2xl border border-dashed border-line bg-white p-5"
      >
        <h3 className="text-base font-semibold text-primary">{label}</h3>
        <p className="text-sm text-muted">Not booked yet</p>
        <Button size="sm" onClick={() => setDialog("edit")}>
          <CalendarPlus /> Book {label}
          <span className="sr-only"> for {slot.candidate}</span>
        </Button>
        {editDialog}
      </article>
    );

  return (
    <div aria-label={`${label} for ${slot.candidate}`} role="group">
      <MockCard
        number={slot.number as 1 | 2 | 3}
        startsAt={m.startsAt}
        candidateTimeZone={slot.timezone ?? undefined}
        kind={m.kind ?? undefined}
        interviewer={m.interviewer ?? undefined}
        status={MOCK_STATUS_LABEL[m.status]}
        reportStatus={m.reportStatus ?? undefined}
      >
        <TeamsLinkBox url={m.teamsLink} />
        {m.notes && <p className="text-sm whitespace-pre-line">{m.notes}</p>}
        <div className="grid gap-2">
          <p className="text-xs font-medium text-muted">
            Interview files ({m.files.length}/10) · only ACL sees these
          </p>
          {m.files.length > 0 && (
            <ul className="flex flex-wrap gap-2" aria-label={`Interview files for ${label}`}>
              {m.files.map((f) => (
                <li key={f.id}>
                  <FileChip
                    name={f.name}
                    size={f.size ?? undefined}
                    href={`/api/files/${f.id}`}
                    onRemove={async () => {
                      const r = await archiveMockFileAction(m.id, f.id);
                      if (!r.ok) return toast.error(r.error);
                      toast.success("Removed");
                      router.refresh();
                    }}
                  />
                </li>
              ))}
            </ul>
          )}
          {m.files.length < 10 && (
            <FileUploader
              ownerType="mock_file"
              ownerId={m.id}
              maxFiles={10}
              existingCount={m.files.length}
              hideDone
              label={`Brief or questions for ${label}`}
              onUploaded={async () => {
                toast.success(`Uploaded to ${label}`);
                await refresh();
              }}
            />
          )}
        </div>
        <ReportBlock mockId={m.id} label={label} report={m.report} />
        <div className="flex flex-wrap gap-2 border-t border-line pt-3">
          <Button variant="outline" size="sm" onClick={() => setDialog("edit")}>
            <Pencil /> Edit<span className="sr-only"> {label}</span>
          </Button>
          <ScoreButton mockId={m.id} label={`${label} · ${slot.candidate}`} score={m.score} />
          <Button variant="ghost" size="sm" onClick={() => setDialog("remove")}>
            <Trash2 /> Remove<span className="sr-only"> {label}</span>
          </Button>
        </div>
      </MockCard>
      {editDialog}
      <ConfirmDialog
        open={dialog === "remove"}
        onOpenChange={(o) => setDialog(o ? "remove" : null)}
        title={`Remove ${label} of ${slot.candidate}?`}
        description="The mock, its files, report and score sheet are archived. The slot can be booked again."
        confirmLabel="Remove"
        tone="danger"
        onConfirm={async () => {
          check(await archiveMockAction(m.id));
          router.refresh();
        }}
      />
    </div>
  );
}

function MockDialog({
  slot,
  open,
  onOpenChange,
  defaultTeamsLink,
}: {
  slot: MockSlotData;
  open: boolean;
  onOpenChange: (o: boolean) => void;
  defaultTeamsLink?: string;
}) {
  const router = useRouter();
  const m: Partial<MockData> = slot.mock ?? {};
  const label = `Mock ${slot.number}`;
  const listId = `kinds-${slot.enrolmentId}-${slot.number}`;
  return (
    <FormDialog
      open={open}
      onOpenChange={onOpenChange}
      title={slot.mock ? `${label} · ${slot.candidate}` : `Book ${label} for ${slot.candidate}`}
      description={`Sri Lanka time.${slot.timezone ? ` The candidate also sees it in ${slot.timezone}.` : ""}`}
      submitLabel={slot.mock ? "Save" : "Book"}
      onSubmit={async (data) => {
        check(await saveMockAction(slot.enrolmentId, slot.number, data));
        router.refresh();
      }}
    >
      <div className="grid grid-cols-2 gap-4">
        <Field label="Date" name="date" type="date" defaultValue={m.date ?? ""} required />
        <Field label="Time" name="time" type="time" defaultValue={m.time ?? ""} required />
      </div>
      <Field
        label="Interview type"
        name="kind"
        list={listId}
        defaultValue={m.kind ?? ""}
        placeholder="e.g. APC final assessment"
      />
      <datalist id={listId}>
        {MOCK_KINDS.map((k) => (
          <option key={k} value={k} />
        ))}
      </datalist>
      <Field label="Interviewer" name="interviewer" defaultValue={m.interviewer ?? ""} />
      <SelectField
        label="Status"
        name="status"
        defaultValue={m.status ?? "scheduled"}
        options={MOCK_STATUSES.map((s) => ({ value: s, label: MOCK_STATUS_LABEL[s] }))}
      />
      <Field
        label="Microsoft Teams link"
        name="teamsLink"
        type="url"
        defaultValue={m.teamsLink ?? defaultTeamsLink ?? ""}
        placeholder="https://teams.microsoft.com/…"
      />
      <TextareaField
        label="Notes (only ACL sees these)"
        name="notes"
        rows={3}
        defaultValue={m.notes ?? ""}
      />
      <Checkbox
        name="notify"
        label="Tell the candidate"
        hint="A portal notification when the date is new or changed"
        defaultChecked
      />
    </FormDialog>
  );
}

/** The report of one mock: download, replace or remove; uploading marks it Sent (FR-10.4). */
export function ReportBlock({
  mockId,
  label,
  report,
}: {
  mockId: string;
  label: string;
  report: { id: string; name: string; size: number | null } | null;
}) {
  const router = useRouter();
  const refresh = useRefresh();
  return (
    <div className="grid gap-2">
      <p className="text-xs font-medium text-muted">Report</p>
      {report && (
        <FileChip
          name={report.name}
          size={report.size ?? undefined}
          href={`/api/files/${report.id}`}
          onRemove={async () => {
            const r = await archiveMockFileAction(mockId, report.id);
            if (!r.ok) return toast.error(r.error);
            toast.success("Report removed: it shows as not sent");
            router.refresh();
          }}
        />
      )}
      <FileUploader
        ownerType="mock_report"
        ownerId={mockId}
        kind="document"
        maxFiles={1}
        hideDone
        label={report ? `Replace the ${label} report` : `Upload the ${label} report (PDF or Word)`}
        onUploaded={async () => {
          toast.success(`${label} report sent to the candidate`);
          await refresh();
        }}
      />
    </div>
  );
}

/** Opens the score sheet of a mock (FR-10.7). */
export function ScoreButton({
  mockId,
  label,
  score,
}: {
  mockId: string;
  label: string;
  score: ScoreData | null;
}) {
  const router = useRouter();
  const [open, setOpen] = React.useState(false);
  return (
    <>
      <Button variant="outline" size="sm" onClick={() => setOpen(true)}>
        <ClipboardList />
        {score ? `Score ${score.total}/${SCORE_MAX_TOTAL}` : "Score sheet"}
        <span className="sr-only"> for {label}</span>
      </Button>
      <FormDialog
        open={open}
        onOpenChange={setOpen}
        title={`Score sheet · ${label}`}
        description="Score each criterion from 1 to 10."
        onSubmit={async (data) => {
          check(await saveScoreAction(mockId, data));
          router.refresh();
        }}
      >
        <div className="grid grid-cols-2 gap-3 tab:grid-cols-3">
          {SCORE_CRITERIA.map((c) => (
            <Field
              key={c.key}
              label={c.label}
              name={c.key}
              type="number"
              min={1}
              max={10}
              step={1}
              inputMode="numeric"
              defaultValue={score?.[c.key] ?? ""}
              required
            />
          ))}
        </div>
        <TextareaField
          label="Strengths"
          name="strengths"
          rows={3}
          defaultValue={score?.strengths ?? ""}
        />
        <TextareaField
          label="Areas to improve"
          name="improve"
          rows={3}
          defaultValue={score?.improve ?? ""}
        />
        <SelectField
          label="Recommendation"
          name="verdict"
          defaultValue={score?.verdict ?? ""}
          options={[
            { value: "", label: "Not decided" },
            ...VERDICTS.map((v) => ({ value: v, label: VERDICT_LABEL[v] })),
          ]}
        />
        <Checkbox
          name="published"
          label="Share with candidate"
          hint="Shown in their portal once the report is sent"
          defaultChecked={score?.published ?? false}
        />
      </FormDialog>
    </>
  );
}

export function SharedTag({ score }: { score: ScoreData | null }) {
  if (!score) return null;
  return score.published ? (
    <StatusTag tone="success">Shared</StatusTag>
  ) : (
    <StatusTag tone="neutral">Not shared</StatusTag>
  );
}

/** Study materials for one candidate (FR-10.5). */
export function CandidateMaterials({
  enrolmentId,
  name,
  files,
}: {
  enrolmentId: string;
  name: string;
  files: { id: string; name: string; size: number | null }[];
}) {
  const router = useRouter();
  const refresh = useRefresh();
  return (
    <div className="grid gap-2">
      {files.length > 0 ? (
        <ul className="flex flex-wrap gap-2" aria-label={`Study materials for ${name}`}>
          {files.map((f) => (
            <li key={f.id}>
              <FileChip
                name={f.name}
                size={f.size ?? undefined}
                href={`/api/files/${f.id}`}
                onRemove={async () => {
                  const r = await archiveCandidateMaterialAction(enrolmentId, f.id);
                  if (!r.ok) return toast.error(r.error);
                  toast.success("Removed");
                  router.refresh();
                }}
              />
            </li>
          ))}
        </ul>
      ) : (
        <p className="text-sm text-muted">No study materials yet.</p>
      )}
      {files.length < 10 && (
        <FileUploader
          ownerType="candidate_material"
          ownerId={enrolmentId}
          maxFiles={10}
          existingCount={files.length}
          hideDone
          label={`Study materials for ${name}`}
          onUploaded={async () => {
            toast.success("Study material added");
            await refresh();
          }}
        />
      )}
    </div>
  );
}
