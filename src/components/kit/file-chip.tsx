import * as React from "react";
import { FileArchive, FileImage, FileSpreadsheet, FileText, Presentation, X } from "lucide-react";
import { cn } from "@/lib/cn";
import { extensionOf, formatBytes } from "@/lib/files";

function iconFor(name: string) {
  const ext = extensionOf(name);
  if (["xls", "xlsx", "csv"].includes(ext)) return FileSpreadsheet;
  if (["ppt", "pptx"].includes(ext)) return Presentation;
  if (["jpg", "jpeg", "png", "webp", "gif"].includes(ext)) return FileImage;
  if (ext === "zip") return FileArchive;
  return FileText;
}

export function FileChip({
  name,
  size,
  href,
  onRemove,
  className,
}: {
  name: string;
  size?: number;
  /** Signed download URL (NFR-1.5). Without it the chip is not a link. */
  href?: string;
  onRemove?: () => void;
  className?: string;
}) {
  const Icon = iconFor(name);
  const body = (
    <>
      <Icon className="size-4 shrink-0 text-primary-500" aria-hidden />
      <span className="truncate">{name}</span>
      {size !== undefined && <span className="shrink-0 text-muted">{formatBytes(size)}</span>}
    </>
  );
  return (
    <span
      className={cn(
        "inline-flex max-w-full items-center gap-2 rounded-lg border border-line bg-white px-2.5 py-1.5 text-xs",
        className,
      )}
    >
      {href ? (
        <a
          href={href}
          target="_blank"
          rel="noopener noreferrer"
          className="flex min-w-0 items-center gap-2 hover:underline"
        >
          {body}
        </a>
      ) : (
        body
      )}
      {onRemove && (
        <button
          type="button"
          onClick={onRemove}
          aria-label={`Remove ${name}`}
          className="rounded p-0.5 text-muted hover:bg-danger-50 hover:text-danger"
        >
          <X className="size-3.5" />
        </button>
      )}
    </span>
  );
}
