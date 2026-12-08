"use client";

import * as React from "react";
import { useRouter } from "next/navigation";
import * as Menu from "@radix-ui/react-dropdown-menu";
import { Mail, Megaphone, MoreHorizontal, Paperclip, Pencil, Trash2 } from "lucide-react";
import { ConfirmDialog, FileChip, FormDialog, StatusTag, toast } from "@/components/kit";
import { Button } from "@/components/ui/button";
import { Checkbox } from "@/components/ui/checkbox";
import { Dialog, DialogContent, DialogDescription, DialogTitle } from "@/components/ui/dialog";
import { Field } from "@/components/ui/field";
import { SelectField } from "@/components/ui/select-field";
import { TextareaField } from "@/components/ui/textarea-field";
import { FileUploader } from "@/components/upload/file-uploader";
import type { ActionResult } from "@/lib/action-result";
import {
  archiveNoticeAction,
  archiveNoticeFileAction,
  noticeFilesChangedAction,
  postNoticeAction,
  updateNoticeAction,
} from "./actions";

const MAX_ATTACHMENTS = 3;

export interface CourseOption {
  id: string;
  name: string;
  batches: { id: string; code: string }[];
}

export interface NoticeView {
  id: string;
  title: string;
  body: string;
  audienceLabel: string;
  posted: string;
  postedBy: string | null;
  email: "none" | "sending" | "sent";
  emailCount: number | null;
  files: { id: string; name: string; size: number | null }[];
}

function check(r: ActionResult) {
  if (!r.ok) {
    const fields = Object.values(r.fieldErrors ?? {});
    throw new Error(fields.length ? fields.join(" · ") : r.error);
  }
  toast.success(r.message ?? "Saved");
}

/**
 * FR-9.1, FR-9.2: post a notice, then optionally attach files. In a batch
 * workspace `fixed` names the batch, and the choice is this batch, its whole
 * course or everyone.
 */
export function PostNoticeDialog({
  courses,
  fixed,
}: {
  courses: CourseOption[];
  fixed?: {
    courseId: string;
    batchId: string;
    batchLabel: string;
    courseName: string;
    /** "batch" or "session". */
    word: string;
    words: string;
  };
}) {
  const router = useRouter();
  const [open, setOpen] = React.useState(false);
  const [audience, setAudience] = React.useState<"all" | "course" | "batch">(
    fixed ? "batch" : "all",
  );
  const [courseId, setCourseId] = React.useState(fixed?.courseId ?? courses[0]?.id ?? "");
  const [noticeId, setNoticeId] = React.useState<string | null>(null);
  const batches = courses.find((c) => c.id === courseId)?.batches ?? [];

  const audienceOptions = fixed
    ? [
        { value: "batch", label: `This ${fixed.word} (${fixed.batchLabel})` },
        { value: "course", label: `All ${fixed.words} of ${fixed.courseName}` },
        { value: "all", label: "All students" },
      ]
    : [
        { value: "all", label: "All students" },
        { value: "course", label: "One course (all its batches)" },
        { value: "batch", label: "One batch" },
      ];

  return (
    <>
      <FormDialog
        trigger={
          <Button>
            <Megaphone /> Post notice
          </Button>
        }
        open={open}
        onOpenChange={setOpen}
        title="Post a notice"
        description="Students see it in their portal with a notification."
        submitLabel="Post notice"
        onSubmit={async (data) => {
          const r = await postNoticeAction(data);
          check(r);
          router.refresh();
          if (r.ok && r.noticeId) setNoticeId(r.noticeId);
        }}
      >
        <SelectField
          label="Who sees it"
          name="audience"
          value={audience}
          onChange={(e) => setAudience(e.target.value as typeof audience)}
          options={audienceOptions}
        />
        {fixed ? (
          <>
            <input type="hidden" name="courseId" value={fixed.courseId} />
            <input type="hidden" name="batchId" value={fixed.batchId} />
          </>
        ) : (
          audience !== "all" && (
            <div className="grid gap-4 tab:grid-cols-2">
              <SelectField
                label="Course"
                name="courseId"
                value={courseId}
                onChange={(e) => setCourseId(e.target.value)}
                options={courses.map((c) => ({ value: c.id, label: c.name }))}
              />
              {audience === "batch" && (
                <SelectField
                  key={courseId}
                  label="Batch"
                  name="batchId"
                  options={batches.map((b) => ({ value: b.id, label: b.code }))}
                />
              )}
            </div>
          )
        )}
        <Field label="Title" name="title" required maxLength={200} />
        <TextareaField label="Notice" name="body" rows={6} required maxLength={10000} />
        <Checkbox
          name="email"
          label="Also email it to the students"
          hint="The email gives the title and a link to read it in the portal"
        />
      </FormDialog>
      <AttachDialog
        noticeId={noticeId}
        existing={0}
        title="Attach a file"
        description="Optional: up to 3 files students can open with the notice."
        onClose={() => {
          setNoticeId(null);
          router.refresh();
        }}
      />
    </>
  );
}

function AttachDialog({
  noticeId,
  existing,
  title,
  description,
  onClose,
}: {
  noticeId: string | null;
  existing: number;
  title: string;
  description?: string;
  onClose: () => void;
}) {
  return (
    <Dialog open={!!noticeId} onOpenChange={(o) => !o && onClose()}>
      <DialogContent>
        <DialogTitle>{title}</DialogTitle>
        {description && <DialogDescription className="mt-1">{description}</DialogDescription>}
        <div className="mt-4">
          {noticeId && (
            <FileUploader
              ownerType="notice_attachment"
              ownerId={noticeId}
              maxFiles={MAX_ATTACHMENTS}
              existingCount={existing}
              onUploaded={async () => {
                toast.success("Attached");
                await noticeFilesChangedAction();
              }}
            />
          )}
        </div>
        <div className="mt-5 flex justify-end">
          <Button onClick={onClose}>Done</Button>
        </div>
      </DialogContent>
    </Dialog>
  );
}

export function NoticeList({ notices, emptyText }: { notices: NoticeView[]; emptyText: string }) {
  if (notices.length === 0)
    return (
      <div className="rounded-2xl border border-dashed border-line bg-white px-4 py-12 text-center text-sm text-muted">
        {emptyText}
      </div>
    );
  return (
    <ul className="grid gap-3" aria-label="Notices">
      {notices.map((n) => (
        <NoticeCard key={n.id} notice={n} />
      ))}
    </ul>
  );
}

function NoticeCard({ notice: n }: { notice: NoticeView }) {
  const router = useRouter();
  const [dialog, setDialog] = React.useState<"edit" | "attach" | "remove" | null>(null);
  return (
    <li className="rounded-2xl border border-line bg-white p-4">
      <div className="flex items-start gap-3">
        <div className="min-w-0 flex-1">
          <div className="flex flex-wrap items-center gap-2">
            <h3 className="font-semibold text-ink">{n.title}</h3>
            <StatusTag>{n.audienceLabel}</StatusTag>
          </div>
          <p className="mt-0.5 text-xs text-muted">
            {n.posted}
            {n.postedBy && ` · ${n.postedBy}`}
            {n.email !== "none" && (
              <span className="ml-2 inline-flex items-center gap-1">
                <Mail className="size-3.5" aria-hidden />
                {n.email === "sent" ? `Emailed to ${n.emailCount ?? 0}` : "Emails sending"}
              </span>
            )}
          </p>
        </div>
        <Menu.Root modal={false}>
          <Menu.Trigger asChild>
            <Button variant="ghost" size="icon" aria-label={`Actions for notice ${n.title}`}>
              <MoreHorizontal />
            </Button>
          </Menu.Trigger>
          <Menu.Portal>
            <Menu.Content
              align="end"
              sideOffset={4}
              className="z-50 min-w-44 rounded-xl border border-line bg-white p-1 text-sm shadow-lg"
            >
              <Item icon={Pencil} label="Edit" onSelect={() => setDialog("edit")} />
              {n.files.length < MAX_ATTACHMENTS && (
                <Item icon={Paperclip} label="Attach file" onSelect={() => setDialog("attach")} />
              )}
              <Item icon={Trash2} label="Remove" onSelect={() => setDialog("remove")} />
            </Menu.Content>
          </Menu.Portal>
        </Menu.Root>
      </div>
      <p className="mt-3 text-sm whitespace-pre-line text-ink">{n.body}</p>
      {n.files.length > 0 && (
        <ul className="mt-3 flex flex-wrap gap-2" aria-label="Attachments">
          {n.files.map((f) => (
            <li key={f.id}>
              <FileChip
                name={f.name}
                size={f.size ?? undefined}
                href={`/api/files/${f.id}`}
                onRemove={async () => {
                  const r = await archiveNoticeFileAction(n.id, f.id);
                  if (!r.ok) return toast.error(r.error);
                  toast.success(r.message ?? "Removed");
                  router.refresh();
                }}
              />
            </li>
          ))}
        </ul>
      )}

      <FormDialog
        open={dialog === "edit"}
        onOpenChange={(o) => setDialog(o ? "edit" : null)}
        title="Edit notice"
        description="Students see the new wording; nobody is notified again."
        onSubmit={async (data) => {
          check(await updateNoticeAction(n.id, data));
          router.refresh();
        }}
      >
        <Field label="Title" name="title" defaultValue={n.title} required maxLength={200} />
        <TextareaField
          label="Notice"
          name="body"
          rows={6}
          defaultValue={n.body}
          required
          maxLength={10000}
        />
      </FormDialog>
      <AttachDialog
        noticeId={dialog === "attach" ? n.id : null}
        existing={n.files.length}
        title="Attach a file"
        onClose={() => {
          setDialog(null);
          router.refresh();
        }}
      />
      <ConfirmDialog
        open={dialog === "remove"}
        onOpenChange={(o) => setDialog(o ? "remove" : null)}
        title="Remove this notice?"
        description="Students no longer see it. It is archived, not deleted."
        confirmLabel="Remove"
        tone="danger"
        onConfirm={async () => {
          check(await archiveNoticeAction(n.id));
          router.refresh();
        }}
      />
    </li>
  );
}

function Item({
  icon: Icon,
  label,
  onSelect,
}: {
  icon: typeof Pencil;
  label: string;
  onSelect: () => void;
}) {
  return (
    <Menu.Item
      onSelect={onSelect}
      className="flex cursor-pointer items-center gap-2 rounded-lg px-3 py-2 outline-none data-highlighted:bg-primary-50"
    >
      <Icon className="size-4 text-primary-400" aria-hidden /> {label}
    </Menu.Item>
  );
}
