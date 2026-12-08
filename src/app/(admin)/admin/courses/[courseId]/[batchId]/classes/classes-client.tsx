"use client";

import * as React from "react";
import { useRouter } from "next/navigation";
import * as Menu from "@radix-ui/react-dropdown-menu";
import {
  CalendarClock,
  CalendarX,
  ChevronDown,
  ListPlus,
  Link2,
  MoreHorizontal,
  Pencil,
  Trash2,
  User,
} from "lucide-react";
import {
  ClassTile,
  ConfirmDialog,
  FileChip,
  FormDialog,
  StatusTag,
  toast,
  type ClassState,
} from "@/components/kit";
import { Button } from "@/components/ui/button";
import { Checkbox } from "@/components/ui/checkbox";
import { Field } from "@/components/ui/field";
import { TextareaField } from "@/components/ui/textarea-field";
import { FileUploader } from "@/components/upload/file-uploader";
import type { ActionResult } from "@/lib/action-result";
import { cn } from "@/lib/cn";
import {
  archiveClassAction,
  archiveClassFileAction,
  classFilesChangedAction,
  clearClassDateAction,
  ensureClassAction,
  fillFromSyllabusAction,
  scheduleClassAction,
  updateClassDetailsAction,
} from "../../../class-actions";

const MAX_FILES = 10;

interface FileView {
  id: string;
  name: string;
  size: number | null;
}

export interface SlotView {
  number: number;
  state: ClassState;
  cls: {
    id: string;
    topic: string | null;
    startsAt: string | null;
    start: { date: string; time: string };
    endTime: string;
    meetingLink: string | null;
    lecturer: string | null;
    notes: string | null;
    links: string[];
    rescheduled: boolean;
    files: FileView[];
    syllabusFiles: FileView[];
  } | null;
}

const pad = (n: number) => String(n).padStart(2, "0");

function check(r: ActionResult) {
  if (!r.ok) {
    const fields = Object.values(r.fieldErrors ?? {});
    throw new Error(fields.length ? fields.join(" · ") : r.error);
  }
  toast.success(r.message ?? "Saved");
}

export function FillFromSyllabusButton({ batchId, count }: { batchId: string; count: number }) {
  const router = useRouter();
  const [busy, setBusy] = React.useState(false);
  return (
    <Button
      variant="outline"
      disabled={busy}
      onClick={async () => {
        setBusy(true);
        const r = await fillFromSyllabusAction(batchId);
        setBusy(false);
        if (!r.ok) return toast.error(r.error);
        toast.success(r.message ?? "Added");
        router.refresh();
      }}
    >
      <ListPlus /> Add {count} from syllabus
    </Button>
  );
}

export function ClassCalendar({
  batchId,
  groups,
  defaultTimes,
}: {
  batchId: string;
  groups: { month: string; slots: SlotView[] }[];
  defaultTimes: { start: string; end: string };
}) {
  if (groups.length === 0)
    return (
      <div className="rounded-2xl border border-dashed border-line bg-white px-4 py-12 text-center text-sm text-muted">
        No classes yet. Set the number of classes in Batch settings, or add the course syllabus and
        then “Add from syllabus”.
      </div>
    );
  return (
    <div className="grid gap-8">
      {groups.map((g) => (
        <section key={g.month} aria-labelledby={`m-${g.month}`}>
          <h2 id={`m-${g.month}`} className="mb-3 text-base font-semibold text-primary">
            {g.month}
          </h2>
          <ol className="grid gap-3 tab:grid-cols-2 xl:grid-cols-3">
            {g.slots.map((s) => (
              <li key={s.number}>
                <ClassCard batchId={batchId} slot={s} defaultTimes={defaultTimes} />
              </li>
            ))}
          </ol>
        </section>
      ))}
    </div>
  );
}

function ClassCard({
  batchId,
  slot,
  defaultTimes,
}: {
  batchId: string;
  slot: SlotView;
  defaultTimes: { start: string; end: string };
}) {
  const router = useRouter();
  const { cls, number } = slot;
  const [open, setOpen] = React.useState(false);
  const [dialog, setDialog] = React.useState<"date" | "details" | "clear" | "remove" | null>(null);
  const label = `Class ${pad(number)}`;
  const own = cls?.files.length ?? 0;
  const fileCount = own + (cls?.syllabusFiles.length ?? 0);
  const refresh = async () => {
    await classFilesChangedAction();
    router.refresh();
  };

  const uploader = (
    <FileUploader
      ownerType="class_material"
      ownerId={cls?.id ?? null}
      resolveOwnerId={async () => {
        const r = await ensureClassAction(batchId, number);
        if (!r.ok || !r.classId) throw new Error(r.ok ? "Could not create the class" : r.error);
        return r.classId;
      }}
      maxFiles={MAX_FILES}
      existingCount={own}
      hideDone
      label={`Drop files for ${label} here or click to choose`}
      onUploaded={async () => {
        toast.success(`Uploaded to ${label}`);
        await refresh();
      }}
    />
  );

  if (!cls)
    return (
      <ClassTile number={number} state="empty">
        {uploader}
      </ClassTile>
    );

  const panelId = `class-${cls.id}`;
  return (
    <ClassTile
      number={number}
      topic={cls.topic ?? undefined}
      startsAt={cls.startsAt}
      state={slot.state}
      fileCount={fileCount}
      meetingLink={cls.meetingLink ?? undefined}
    >
      {(cls.rescheduled || cls.lecturer) && (
        <div className="flex flex-wrap items-center gap-2 text-xs text-muted">
          {cls.rescheduled && <StatusTag tone="warning">Rescheduled</StatusTag>}
          {cls.lecturer && (
            <span className="flex items-center gap-1">
              <User className="size-3.5" aria-hidden /> {cls.lecturer}
            </span>
          )}
        </div>
      )}
      <div className="flex items-center gap-1 border-t border-line pt-2">
        <Button
          variant="ghost"
          size="sm"
          aria-expanded={open}
          aria-controls={panelId}
          onClick={() => setOpen((o) => !o)}
        >
          Materials ({fileCount})<span className="sr-only"> for {label}</span>
          <ChevronDown className={cn("transition-transform", open && "rotate-180")} aria-hidden />
        </Button>
        <span className="flex-1" />
        <Button variant="ghost" size="sm" onClick={() => setDialog("date")}>
          <CalendarClock /> {cls.startsAt ? "Reschedule" : "Set date"}
          <span className="sr-only"> {label}</span>
        </Button>
        <Menu.Root modal={false}>
          <Menu.Trigger asChild>
            <Button variant="ghost" size="icon" aria-label={`More actions for ${label}`}>
              <MoreHorizontal />
            </Button>
          </Menu.Trigger>
          <Menu.Portal>
            <Menu.Content
              align="end"
              sideOffset={4}
              className="z-50 min-w-48 rounded-xl border border-line bg-white p-1 text-sm shadow-lg"
            >
              <MenuItem icon={Pencil} label="Edit details" onSelect={() => setDialog("details")} />
              {cls.startsAt && (
                <MenuItem icon={CalendarX} label="Clear date" onSelect={() => setDialog("clear")} />
              )}
              <MenuItem icon={Trash2} label="Remove class" onSelect={() => setDialog("remove")} />
            </Menu.Content>
          </Menu.Portal>
        </Menu.Root>
      </div>

      {open && (
        <div id={panelId} className="grid gap-3">
          {cls.notes && <p className="text-sm whitespace-pre-line text-ink">{cls.notes}</p>}
          {cls.links.length > 0 && (
            <ul className="grid gap-1 text-sm">
              {cls.links.map((l) => (
                <li key={l}>
                  <a
                    href={l}
                    target="_blank"
                    rel="noopener noreferrer"
                    className="flex items-center gap-1 break-all text-primary hover:underline"
                  >
                    <Link2 className="size-3.5 shrink-0" aria-hidden /> {l}
                  </a>
                </li>
              ))}
            </ul>
          )}
          {fileCount > 0 && (
            <ul className="flex flex-wrap gap-2" aria-label={`Files for ${label}`}>
              {cls.files.map((f) => (
                <li key={f.id}>
                  <FileChip
                    name={f.name}
                    size={f.size ?? undefined}
                    href={`/api/files/${f.id}`}
                    onRemove={async () => {
                      const r = await archiveClassFileAction(cls.id, f.id);
                      if (!r.ok) return toast.error(r.error);
                      toast.success(r.message ?? "Removed");
                      router.refresh();
                    }}
                  />
                </li>
              ))}
              {cls.syllabusFiles.map((f) => (
                <li key={f.id} title="From the course syllabus">
                  <FileChip name={f.name} size={f.size ?? undefined} href={`/api/files/${f.id}`} />
                </li>
              ))}
            </ul>
          )}
          {cls.syllabusFiles.length > 0 && (
            <p className="text-xs text-muted">
              Files without a remove button come from the course syllabus; change them there.
            </p>
          )}
          {own < MAX_FILES ? (
            uploader
          ) : (
            <p className="text-sm text-muted">This class has the maximum of {MAX_FILES} files.</p>
          )}
        </div>
      )}

      <FormDialog
        open={dialog === "date"}
        onOpenChange={(o) => setDialog(o ? "date" : null)}
        title={cls.startsAt ? `Reschedule ${label}` : `Set the date of ${label}`}
        description="Sri Lanka time."
        submitLabel={cls.startsAt ? "Reschedule" : "Save date"}
        onSubmit={async (data) => {
          check(await scheduleClassAction(cls.id, data));
          router.refresh();
        }}
      >
        <Field label="Date" name="date" type="date" defaultValue={cls.start.date} required />
        <div className="grid grid-cols-2 gap-4">
          <Field
            label="Start time"
            name="start"
            type="time"
            defaultValue={cls.start.time || defaultTimes.start}
            required
          />
          <Field
            label="End time (optional)"
            name="end"
            type="time"
            defaultValue={cls.endTime || defaultTimes.end}
          />
        </div>
        <Checkbox
          name="notify"
          label="Tell the students"
          hint="A portal notification and an email to every active student of this batch"
          defaultChecked={!!cls.startsAt}
        />
      </FormDialog>

      <FormDialog
        open={dialog === "details"}
        onOpenChange={(o) => setDialog(o ? "details" : null)}
        title={`${label} details`}
        onSubmit={async (data) => {
          check(await updateClassDetailsAction(cls.id, data));
          router.refresh();
        }}
      >
        <Field label="Topic" name="topic" defaultValue={cls.topic ?? ""} />
        <Field
          label="Meeting link (Teams or Zoom)"
          name="meetingLink"
          type="url"
          defaultValue={cls.meetingLink ?? ""}
          placeholder="https://teams.microsoft.com/…"
        />
        <Field label="Lecturer" name="lecturer" defaultValue={cls.lecturer ?? ""} />
        <TextareaField
          label="Notes for students"
          name="notes"
          rows={3}
          defaultValue={cls.notes ?? ""}
        />
        <TextareaField
          label="Extra links"
          name="links"
          rows={3}
          defaultValue={cls.links.join("\n")}
          hint="One https:// link per line"
        />
        <Checkbox
          name="allBatches"
          label={`Use these details for ${label} in every batch of this course`}
          hint="Dates stay each batch's own"
        />
      </FormDialog>

      <ConfirmDialog
        open={dialog === "clear"}
        onOpenChange={(o) => setDialog(o ? "clear" : null)}
        title={`Clear the date of ${label}?`}
        description="It moves to “Date not set”. Students are not told."
        confirmLabel="Clear date"
        onConfirm={async () => {
          check(await clearClassDateAction(cls.id));
          router.refresh();
        }}
      />
      <ConfirmDialog
        open={dialog === "remove"}
        onOpenChange={(o) => setDialog(o ? "remove" : null)}
        title={`Remove ${label}?`}
        description={
          own
            ? `Its ${own} file${own === 1 ? " is" : "s are"} archived with it. The slot stays empty.`
            : "It is archived; the slot stays empty."
        }
        confirmLabel="Remove"
        tone="danger"
        onConfirm={async () => {
          check(await archiveClassAction(cls.id));
          router.refresh();
        }}
      />
    </ClassTile>
  );
}

function MenuItem({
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
