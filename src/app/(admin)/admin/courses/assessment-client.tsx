"use client";

import * as React from "react";
import { useRouter } from "next/navigation";
import { CalendarDays, ExternalLink, Pencil } from "lucide-react";
import { FileChip, FormDialog, StatusTag, toast } from "@/components/kit";
import { Button } from "@/components/ui/button";
import { Card } from "@/components/ui/card";
import { Dialog, DialogContent, DialogDescription, DialogTitle } from "@/components/ui/dialog";
import { Field } from "@/components/ui/field";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { TextareaField } from "@/components/ui/textarea-field";
import { FileUploader } from "@/components/upload/file-uploader";
import type { ActionResult } from "@/lib/action-result";
import { formatDateTime } from "@/lib/dates";
import {
  addReceivedWorkAction,
  archiveAssessmentFileAction,
  archiveSubmissionFileAction,
  assessmentFilesChangedAction,
  markSubmissionAction,
  updateAssessmentAction,
} from "./assessment-actions";
import type { AssessmentData, CellData, FileData, VersionData } from "./assessment-views";

/** Advanced QS'ing assessment admin components (FR-11.1 to FR-11.3). */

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
    await assessmentFilesChangedAction();
    router.refresh();
  };
}

function Files({
  files,
  label,
  onRemove,
}: {
  files: FileData[];
  label: string;
  onRemove?: (f: FileData) => Promise<void>;
}) {
  if (!files.length) return null;
  return (
    <ul className="flex flex-wrap gap-2" aria-label={label}>
      {files.map((f) => (
        <li key={f.id}>
          <FileChip
            name={f.name}
            size={f.size ?? undefined}
            href={`/api/files/${f.id}`}
            onRemove={onRemove ? () => void onRemove(f) : undefined}
          />
        </li>
      ))}
    </ul>
  );
}

/** One module's assessment: details, question paper files and the edit form (FR-11.1). */
export function AssessmentAdminCard({ a }: { a: AssessmentData }) {
  const router = useRouter();
  const refresh = useRefresh();
  const [open, setOpen] = React.useState(false);
  const label = `Module ${a.moduleNo}`;
  return (
    <Card className="grid content-start gap-3" aria-label={`${label}: ${a.title}`} role="group">
      <div className="flex items-start justify-between gap-2">
        <div className="min-w-0">
          <p className="text-xs font-medium tracking-wide text-muted uppercase">{label}</p>
          <h3 className="font-semibold">{a.title}</h3>
        </div>
        <Button variant="ghost" size="sm" onClick={() => setOpen(true)}>
          <Pencil /> Edit<span className="sr-only"> {label}</span>
        </Button>
      </div>
      <p className="flex flex-wrap items-center gap-x-3 gap-y-1 text-sm text-muted">
        <span className="flex items-center gap-1">
          <CalendarDays className="size-4 text-primary-400" aria-hidden />
          {a.dueLabel ? `Due ${a.dueLabel}` : "No due date"}
        </span>
        <span>{a.totalMarks} marks</span>
      </p>
      {a.instructions && (
        <p className="line-clamp-3 text-sm whitespace-pre-line">{a.instructions}</p>
      )}
      {a.onlineLink && (
        <a
          href={a.onlineLink}
          target="_blank"
          rel="noopener noreferrer"
          className="flex items-center gap-1 text-sm text-primary hover:underline"
        >
          <ExternalLink className="size-3.5" aria-hidden /> Online form
        </a>
      )}
      <Files
        files={a.papers}
        label={`Question paper for ${label}`}
        onRemove={async (f) => {
          const r = await archiveAssessmentFileAction(a.id, f.id);
          if (!r.ok) return void toast.error(r.error);
          toast.success("Removed");
          router.refresh();
        }}
      />
      {a.papers.length < 10 && (
        <FileUploader
          ownerType="assessment_paper"
          ownerId={a.id}
          maxFiles={10}
          existingCount={a.papers.length}
          hideDone
          label={`Question paper or brief for ${label}`}
          onUploaded={async () => {
            toast.success(`Uploaded to ${label}`);
            await refresh();
          }}
        />
      )}
      <FormDialog
        open={open}
        onOpenChange={setOpen}
        title={`${label} assessment`}
        description="Submissions after the due date (Sri Lanka) are flagged late."
        onSubmit={async (data) => {
          check(await updateAssessmentAction(a.id, data));
          router.refresh();
        }}
      >
        <Field label="Title" name="title" defaultValue={a.title} required />
        <TextareaField
          label="Instructions"
          name="instructions"
          rows={5}
          defaultValue={a.instructions ?? ""}
        />
        <div className="grid grid-cols-2 gap-4">
          <Field label="Due date" name="dueDate" type="date" defaultValue={a.dueDate} />
          <Field
            label="Total marks"
            name="totalMarks"
            type="number"
            min={1}
            max={1000}
            defaultValue={a.totalMarks}
            required
          />
        </div>
        <Field
          label="Online form link (optional)"
          name="onlineLink"
          type="url"
          defaultValue={a.onlineLink ?? ""}
          placeholder="https://forms.office.com/…"
        />
      </FormDialog>
    </Card>
  );
}

/** A grid cell: status, late flag and mark; opens the student's work for that module. */
export function WorkCell({
  student,
  a,
  cell,
}: {
  student: { enrolmentId: string; name: string };
  a: AssessmentData;
  cell: CellData;
}) {
  const [open, setOpen] = React.useState(false);
  const current = cell.versions.find((v) => v.id === cell.currentId) ?? null;
  return (
    <>
      <button
        type="button"
        onClick={() => setOpen(true)}
        className="inline-flex flex-col items-end gap-1 rounded-lg p-1 text-right hover:bg-primary-50 tab:items-start tab:text-left"
        aria-label={`Module ${a.moduleNo} for ${student.name}: ${cell.status}${cell.late ? ", late" : ""}`}
      >
        <span className="flex flex-wrap gap-1">
          <StatusTag>{cell.status}</StatusTag>
          {cell.late && <StatusTag>Late</StatusTag>}
        </span>
        {current?.mark != null ? (
          <span className="text-xs font-semibold tabular-nums">
            {current.mark} / {a.totalMarks}
          </span>
        ) : cell.versions.length > 1 ? (
          <span className="text-xs text-muted">{cell.versions.length} versions</span>
        ) : null}
      </button>
      <WorkDialog open={open} onOpenChange={setOpen} student={student} a={a} cell={cell} />
    </>
  );
}

function WorkDialog({
  open,
  onOpenChange,
  student,
  a,
  cell,
}: {
  open: boolean;
  onOpenChange: (o: boolean) => void;
  student: { enrolmentId: string; name: string };
  a: AssessmentData;
  cell: CellData;
}) {
  const marked = cell.versions.some((v) => v.marked);
  return (
    <Dialog open={open} onOpenChange={onOpenChange}>
      <DialogContent className="max-w-2xl">
        <DialogTitle>
          {student.name} · Module {a.moduleNo}
        </DialogTitle>
        <DialogDescription>
          {a.title} · {a.dueLabel ? `due ${a.dueLabel}` : "no due date"} · {a.totalMarks} marks
        </DialogDescription>
        <div className="mt-4 grid gap-4">
          {cell.versions.length === 0 && (
            <p className="rounded-xl bg-page px-4 py-3 text-sm text-muted">
              Nothing submitted yet{cell.status === "Overdue" ? ": the due date has passed" : ""}.
            </p>
          )}
          {cell.versions.map((v) => (
            <VersionBlock
              key={v.id}
              v={v}
              a={a}
              isCurrent={v.id === cell.currentId}
              moduleLabel={`Module ${a.moduleNo}`}
            />
          ))}
          {!marked && <ReceivedWork assessmentId={a.id} enrolmentId={student.enrolmentId} />}
        </div>
      </DialogContent>
    </Dialog>
  );
}

function VersionBlock({
  v,
  a,
  isCurrent,
  moduleLabel,
}: {
  v: VersionData;
  a: AssessmentData;
  isCurrent: boolean;
  moduleLabel: string;
}) {
  const router = useRouter();
  const refresh = useRefresh();
  const [pending, setPending] = React.useState(false);
  const [error, setError] = React.useState<string | null>(null);
  const removeFile = async (f: FileData) => {
    const r = await archiveSubmissionFileAction(v.id, f.id);
    if (!r.ok) return void toast.error(r.error);
    toast.success("Removed");
    router.refresh();
  };
  return (
    <section
      aria-label={`Version ${v.version}`}
      className={`grid gap-3 rounded-xl border p-4 ${isCurrent ? "border-primary-200" : "border-line opacity-80"}`}
    >
      <div className="flex flex-wrap items-center justify-between gap-2">
        <h3 className="text-sm font-semibold">
          Version {v.version}
          <span className="ml-2 font-normal text-muted">{formatDateTime(v.submittedAt)}</span>
        </h3>
        <span className="flex gap-1">
          {v.byAcl && <StatusTag tone="neutral">Added by ACL</StatusTag>}
          {v.late && <StatusTag>Late</StatusTag>}
          {v.marked && <StatusTag>Marked</StatusTag>}
        </span>
      </div>
      {v.note && <p className="text-sm whitespace-pre-line">{v.note}</p>}
      <Files
        files={v.files}
        label={`Files of version ${v.version}`}
        onRemove={v.byAcl && !v.marked ? removeFile : undefined}
      />
      {v.byAcl && !v.marked && v.files.length < 10 && (
        <FileUploader
          ownerType="submission_file"
          ownerId={v.id}
          maxFiles={10}
          existingCount={v.files.length}
          hideDone
          label="Add the files received"
          onUploaded={async () => {
            toast.success("File added");
            await refresh();
          }}
        />
      )}
      {isCurrent && (
        <form
          className="grid gap-3 border-t border-line pt-3"
          onSubmit={async (ev) => {
            ev.preventDefault();
            setPending(true);
            setError(null);
            const r = await markSubmissionAction(v.id, new FormData(ev.currentTarget));
            setPending(false);
            if (!r.ok) return setError(Object.values(r.fieldErrors ?? {}).join(" · ") || r.error);
            toast.success(r.message ?? "Saved");
            router.refresh();
          }}
        >
          <div className="grid gap-1.5">
            <Label htmlFor={`mark-${v.id}`}>Mark (out of {a.totalMarks})</Label>
            <Input
              id={`mark-${v.id}`}
              name="mark"
              inputMode="decimal"
              defaultValue={v.mark ?? ""}
              required
              className="max-w-32"
            />
          </div>
          <TextareaField
            label="Feedback"
            name="feedback"
            id={`feedback-${v.id}`}
            rows={4}
            defaultValue={v.feedback ?? ""}
          />
          {error && (
            <p role="alert" className="text-sm text-danger">
              {error}
            </p>
          )}
          <div>
            <Button type="submit" disabled={pending}>
              {v.marked ? "Update mark" : `Mark ${moduleLabel}`}
            </Button>
          </div>
          {v.marked && (
            <div className="grid gap-2">
              <p className="text-xs font-medium text-muted">Marked script</p>
              <Files
                files={v.markedScripts}
                label={`Marked script of version ${v.version}`}
                onRemove={removeFile}
              />
              {v.markedScripts.length < 3 && (
                <FileUploader
                  ownerType="marked_script"
                  ownerId={v.id}
                  maxFiles={3}
                  existingCount={v.markedScripts.length}
                  hideDone
                  label="Attach the marked script"
                  onUploaded={async () => {
                    toast.success("Marked script attached");
                    await refresh();
                  }}
                />
              )}
            </div>
          )}
        </form>
      )}
    </section>
  );
}

/** FR-11.3: add work received by email or WhatsApp as a new version. */
function ReceivedWork({
  assessmentId,
  enrolmentId,
}: {
  assessmentId: string;
  enrolmentId: string;
}) {
  const refresh = useRefresh();
  const [note, setNote] = React.useState("");
  return (
    <details className="rounded-xl bg-page px-4 py-3">
      <summary className="cursor-pointer text-sm font-medium">
        Add work received by email or WhatsApp
      </summary>
      <div className="mt-3 grid gap-3">
        <div className="grid gap-1.5">
          <Label htmlFor={`recv-${assessmentId}-${enrolmentId}`}>Note (optional)</Label>
          <Input
            id={`recv-${assessmentId}-${enrolmentId}`}
            value={note}
            onChange={(e) => setNote(e.target.value)}
            placeholder="e.g. Received by WhatsApp on 12 Dec"
          />
        </div>
        <FileUploader
          ownerType="submission_file"
          maxFiles={10}
          resolveOwnerId={async () => {
            const r = await addReceivedWorkAction(assessmentId, enrolmentId, note);
            if (!r.ok || !r.submissionId)
              throw new Error(r.ok ? "Could not add the version" : r.error);
            return r.submissionId;
          }}
          hideDone
          label="Drop the work here: it becomes a new version"
          onUploaded={async () => {
            toast.success("Work added as a new version");
            await refresh();
          }}
        />
      </div>
    </details>
  );
}
