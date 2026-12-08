import { Download } from "lucide-react";
import { formatBytes } from "@/lib/files";

/** Files a student may open or download (signed links, NFR-1.5). */
export function PortalFileList({
  files,
  label,
}: {
  files: { id: string; name: string; size: number | null }[];
  label: string;
}) {
  return (
    <ul className="grid gap-1" aria-label={label}>
      {files.map((f) => (
        <li key={f.id} className="flex items-center gap-2 text-sm">
          <a
            href={`/api/files/${f.id}`}
            target="_blank"
            rel="noopener noreferrer"
            className="min-w-0 flex-1 truncate text-primary hover:underline"
          >
            {f.name}
          </a>
          {f.size !== null && (
            <span className="shrink-0 text-xs text-muted">{formatBytes(f.size)}</span>
          )}
          <a
            href={`/api/files/${f.id}?download=1`}
            className="shrink-0 rounded p-1 text-muted hover:text-primary"
            aria-label={`Download ${f.name}`}
          >
            <Download className="size-4" aria-hidden />
          </a>
        </li>
      ))}
    </ul>
  );
}
