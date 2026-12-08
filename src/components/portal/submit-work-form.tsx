"use client";

import * as React from "react";
import { useRouter } from "next/navigation";
import { toast } from "@/components/kit";
import { Button } from "@/components/ui/button";
import { TextareaField } from "@/components/ui/textarea-field";
import { FileUploader, type UploadedFile } from "@/components/upload/file-uploader";
import { submitAssessmentAction } from "@/app/(student)/portal/actions";
import { formatBytes } from "@/lib/files";

/**
 * FR-15.9: attach work and submit it as a new version. Files upload under a
 * random draft key first and move onto the version when it is submitted.
 */
export function SubmitWorkForm({
  assessmentId,
  moduleNo,
  resubmit,
}: {
  assessmentId: string;
  moduleNo: number;
  resubmit: boolean;
}) {
  const router = useRouter();
  const [draftKey, setDraftKey] = React.useState(() => crypto.randomUUID());
  const [files, setFiles] = React.useState<UploadedFile[]>([]);
  const [pending, setPending] = React.useState(false);
  const [error, setError] = React.useState<string | null>(null);

  async function onSubmit(e: React.FormEvent<HTMLFormElement>) {
    e.preventDefault();
    setError(null);
    if (!files.length) {
      setError("Attach your work, and wait until it shows as attached.");
      return;
    }
    setPending(true);
    const form = e.currentTarget;
    const data = new FormData(form);
    data.set("draftKey", draftKey);
    const r = await submitAssessmentAction(assessmentId, data);
    setPending(false);
    if (!r.ok) {
      setError(Object.values(r.fieldErrors ?? {}).join(" · ") || r.error);
      return;
    }
    toast.success(r.message ?? "Submitted");
    form.reset();
    setFiles([]);
    setDraftKey(crypto.randomUUID());
    router.refresh();
  }

  return (
    <form onSubmit={onSubmit} className="grid gap-3" noValidate>
      {files.length > 0 && (
        <ul aria-label={`Attached work for Module ${moduleNo}`} className="grid gap-1">
          {files.map((f) => (
            <li
              key={f.id}
              className="flex items-center justify-between gap-2 rounded-lg bg-page px-3 py-1.5 text-sm"
            >
              <span className="truncate">{f.name}</span>
              {f.size !== null && (
                <span className="shrink-0 text-xs text-muted">{formatBytes(f.size)}</span>
              )}
            </li>
          ))}
        </ul>
      )}
      {files.length < 10 && (
        <FileUploader
          key={draftKey}
          ownerType="submission_draft"
          ownerId={draftKey}
          maxFiles={10}
          existingCount={files.length}
          hideDone
          label={`Add your work for Module ${moduleNo} (PDF, Word, Excel, images; up to 25 MB each)`}
          onUploaded={(f) => setFiles((list) => [...list, f])}
        />
      )}
      <TextareaField
        label="Note for ACL (optional)"
        name="note"
        id={`note-${assessmentId}`}
        rows={2}
      />
      {error && (
        <p role="alert" className="text-sm text-danger">
          {error}
        </p>
      )}
      <Button type="submit" disabled={pending} className="w-full tab:w-auto tab:justify-self-start">
        {pending ? "Submitting…" : resubmit ? "Submit new version" : "Submit"}
      </Button>
    </form>
  );
}
