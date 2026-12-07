"use client";

import * as React from "react";
import { UploadCloud } from "lucide-react";
import { cn } from "@/lib/cn";
import {
  checkFiles,
  FILE_KINDS,
  formatBytes,
  MAX_FILES_PER_SLOT,
  type FileKind,
} from "@/lib/files";

/**
 * Drag-and-drop file picker with the 10-file limit (FR-5.2) and type/size checks (O-7).
 * It only selects files; uploading to R2 through presigned URLs arrives in Phase 1.
 * The server repeats every check.
 */
export function DropZone({
  kind = "material",
  existingCount = 0,
  maxFiles = MAX_FILES_PER_SLOT,
  onFiles,
  disabled,
  label = "Drop files here or click to choose",
  className,
}: {
  kind?: FileKind;
  existingCount?: number;
  maxFiles?: number;
  onFiles: (files: File[]) => void;
  disabled?: boolean;
  label?: string;
  className?: string;
}) {
  const inputId = React.useId();
  const [dragging, setDragging] = React.useState(false);
  const [errors, setErrors] = React.useState<string[]>([]);
  const rule = FILE_KINDS[kind];
  const full = existingCount >= maxFiles;

  function handle(list: FileList | null) {
    if (!list) return;
    const { accepted, rejected } = checkFiles(Array.from(list), kind, existingCount, maxFiles);
    setErrors(rejected.map((r) => `${r.file.name}: ${r.reason}`));
    if (accepted.length) onFiles(accepted);
  }

  return (
    <div className={className}>
      <label
        htmlFor={inputId}
        onDragOver={(e) => {
          e.preventDefault();
          if (!disabled && !full) setDragging(true);
        }}
        onDragLeave={() => setDragging(false)}
        onDrop={(e) => {
          e.preventDefault();
          setDragging(false);
          if (!disabled && !full) handle(e.dataTransfer.files);
        }}
        className={cn(
          "flex cursor-pointer flex-col items-center justify-center gap-1.5 rounded-xl border-2 border-dashed border-primary-200 bg-white px-4 py-6 text-center transition-colors hover:border-primary-400",
          dragging && "border-primary bg-primary-50",
          (disabled || full) && "cursor-not-allowed opacity-60",
        )}
      >
        <UploadCloud className="size-6 text-primary-400" aria-hidden />
        <span className="text-sm font-medium text-ink">{full ? "File limit reached" : label}</span>
        <span className="text-xs text-muted">
          {rule.extensions.map((e) => e.toUpperCase()).join(", ")} · up to{" "}
          {formatBytes(rule.maxBytes)} each · {existingCount}/{maxFiles} files
        </span>
        <input
          id={inputId}
          type="file"
          multiple
          className="sr-only"
          accept={rule.extensions.map((e) => `.${e}`).join(",")}
          disabled={disabled || full}
          onChange={(e) => {
            handle(e.target.files);
            e.target.value = "";
          }}
        />
      </label>
      {errors.length > 0 && (
        <ul className="mt-2 space-y-0.5 text-xs text-danger" role="alert">
          {errors.map((err) => (
            <li key={err}>{err}</li>
          ))}
        </ul>
      )}
    </div>
  );
}
