"use client";

import * as React from "react";
import { useRouter } from "next/navigation";
import * as Menu from "@radix-ui/react-dropdown-menu";
import {
  ChevronDown,
  ListPlus,
  MoreHorizontal,
  Paperclip,
  Pencil,
  Plus,
  Trash2,
} from "lucide-react";
import { ConfirmDialog, FileChip, FormDialog, toast } from "@/components/kit";
import { Button } from "@/components/ui/button";
import { Field } from "@/components/ui/field";
import { TextareaField } from "@/components/ui/textarea-field";
import { FileUploader } from "@/components/upload/file-uploader";
import type { ActionResult } from "@/lib/action-result";
import { cn } from "@/lib/cn";
import {
  addSyllabusItemAction,
  addSyllabusTopicsAction,
  archiveSyllabusItemAction,
  archiveSyllabusMaterialAction,
  syllabusUploadedAction,
  updateSyllabusItemAction,
} from "../../actions";

const MAX_FILES = 10;

interface Item {
  id: string;
  number: number;
  topic: string;
  materials: { id: string; name: string; size: number | null }[];
}

const pad = (n: number) => String(n).padStart(2, "0");

function handle(result: ActionResult) {
  if (!result.ok) {
    const fields = Object.values(result.fieldErrors ?? {});
    throw new Error(fields.length ? fields.join(" · ") : result.error);
  }
  toast.success(result.message ?? "Saved");
}

export function AddTopicButtons({
  courseId,
  nextNumber,
}: {
  courseId: string;
  nextNumber: number;
}) {
  const router = useRouter();
  return (
    <>
      <FormDialog
        trigger={
          <Button variant="outline">
            <ListPlus /> Add several
          </Button>
        }
        title="Add several topics"
        description={`One topic per line. They are numbered from Class ${pad(nextNumber)}.`}
        submitLabel="Add topics"
        onSubmit={async (data) => {
          handle(await addSyllabusTopicsAction(courseId, data));
          router.refresh();
        }}
      >
        <TextareaField
          label="Topics"
          name="topics"
          rows={10}
          required
          placeholder={"Introduction to quantity surveying\nMeasurement principles\n…"}
          hint="A leading number like “3.” is removed."
        />
      </FormDialog>
      <FormDialog
        trigger={
          <Button>
            <Plus /> Add topic
          </Button>
        }
        title="Add a topic"
        submitLabel="Add"
        onSubmit={async (data) => {
          handle(await addSyllabusItemAction(courseId, data));
          router.refresh();
        }}
      >
        <TopicFields number={nextNumber} topic="" />
      </FormDialog>
    </>
  );
}

function TopicFields({ number, topic }: { number: number; topic: string }) {
  return (
    <div className="grid gap-4 tab:grid-cols-[8rem_1fr]">
      <Field
        label="Class number"
        name="number"
        inputMode="numeric"
        defaultValue={number}
        required
      />
      <Field label="Topic" name="topic" defaultValue={topic} required />
    </div>
  );
}

export function SyllabusList({ courseId, items }: { courseId: string; items: Item[] }) {
  if (items.length === 0)
    return (
      <div className="rounded-2xl border border-dashed border-line bg-white px-4 py-12 text-center text-sm text-muted">
        No topics yet. Add them one by one, or paste the whole list with “Add several”.
      </div>
    );
  return (
    <ol className="grid gap-2" aria-label="Syllabus">
      {items.map((item) => (
        <SyllabusRow key={item.id} courseId={courseId} item={item} />
      ))}
    </ol>
  );
}

function SyllabusRow({ courseId, item }: { courseId: string; item: Item }) {
  const router = useRouter();
  const [open, setOpen] = React.useState(false);
  const [dialog, setDialog] = React.useState<"edit" | "remove" | null>(null);
  const panelId = `materials-${item.id}`;
  const count = item.materials.length;

  async function removeFile(fileId: string) {
    const r = await archiveSyllabusMaterialAction(courseId, fileId);
    if (!r.ok) return toast.error(r.error);
    toast.success(r.message ?? "Removed");
    router.refresh();
  }

  return (
    <li className="rounded-2xl border border-line bg-white">
      <div className="flex items-center gap-3 p-3 pl-4">
        <span className="flex size-10 shrink-0 items-center justify-center rounded-xl bg-primary-50 text-sm font-semibold text-primary tabular-nums">
          {pad(item.number)}
        </span>
        <p className="min-w-0 flex-1 font-medium">{item.topic}</p>
        <Button
          variant="ghost"
          size="sm"
          aria-expanded={open}
          aria-controls={panelId}
          onClick={() => setOpen((o) => !o)}
        >
          <Paperclip /> {count}
          <span className="sr-only"> files for class {pad(item.number)}</span>
          <ChevronDown className={cn("transition-transform", open && "rotate-180")} aria-hidden />
        </Button>
        <Menu.Root modal={false}>
          <Menu.Trigger asChild>
            <Button
              variant="ghost"
              size="icon"
              aria-label={`Actions for class ${pad(item.number)}`}
            >
              <MoreHorizontal />
            </Button>
          </Menu.Trigger>
          <Menu.Portal>
            <Menu.Content
              align="end"
              sideOffset={4}
              className="z-50 min-w-44 rounded-xl border border-line bg-white p-1 text-sm shadow-lg"
            >
              <MenuItem icon={Pencil} label="Edit topic" onSelect={() => setDialog("edit")} />
              <MenuItem icon={Trash2} label="Remove" onSelect={() => setDialog("remove")} />
            </Menu.Content>
          </Menu.Portal>
        </Menu.Root>
      </div>

      {open && (
        <div id={panelId} className="grid gap-3 border-t border-line p-4">
          {count > 0 && (
            <ul className="flex flex-wrap gap-2" aria-label="Files">
              {item.materials.map((m) => (
                <li key={m.id}>
                  <FileChip
                    name={m.name}
                    size={m.size ?? undefined}
                    href={`/api/files/${m.id}`}
                    onRemove={() => void removeFile(m.id)}
                  />
                </li>
              ))}
            </ul>
          )}
          {count < MAX_FILES ? (
            <FileUploader
              ownerType="syllabus_material"
              ownerId={item.id}
              maxFiles={MAX_FILES}
              existingCount={count}
              label={`Drop files for class ${pad(item.number)} here or click to choose`}
              onUploaded={async () => {
                await syllabusUploadedAction(courseId);
                router.refresh();
              }}
            />
          ) : (
            <p className="text-sm text-muted">This class has the maximum of {MAX_FILES} files.</p>
          )}
        </div>
      )}

      <FormDialog
        open={dialog === "edit"}
        onOpenChange={(o) => setDialog(o ? "edit" : null)}
        title={`Edit class ${pad(item.number)}`}
        onSubmit={async (data) => {
          handle(await updateSyllabusItemAction(courseId, item.id, data));
          router.refresh();
        }}
      >
        <TopicFields number={item.number} topic={item.topic} />
      </FormDialog>
      <ConfirmDialog
        open={dialog === "remove"}
        onOpenChange={(o) => setDialog(o ? "remove" : null)}
        title={`Remove class ${pad(item.number)}?`}
        description={
          count
            ? `Its ${count} file${count === 1 ? " is" : "s are"} archived with it.`
            : "The topic is archived; the audit log keeps it."
        }
        confirmLabel="Remove"
        tone="danger"
        onConfirm={async () => {
          handle(await archiveSyllabusItemAction(courseId, item.id));
          router.refresh();
        }}
      />
    </li>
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
