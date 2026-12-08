/**
 * File allow-list and limits (O-7 suggested answer, FR-5.2, NFR-2.3).
 * Shared by the browser DropZone and, from Phase 1, the server presign route,
 * which must re-check everything here because browser checks can be bypassed.
 */

const MB = 1024 * 1024;

export const FILE_KINDS = {
  /** Class materials, interview files, assessment papers. */
  material: {
    maxBytes: 25 * MB,
    extensions: [
      "pdf",
      "doc",
      "docx",
      "ppt",
      "pptx",
      "xls",
      "xlsx",
      "csv",
      "jpg",
      "jpeg",
      "png",
      "webp",
      "gif",
      "zip",
    ],
  },
  /** CVs and case study reports from mock interview candidates (FR-12.3). */
  document: {
    maxBytes: 10 * MB,
    extensions: ["pdf", "doc", "docx"],
  },
  /** Payment receipts (FR-15.4, FR-16.6). */
  receipt: {
    maxBytes: 10 * MB,
    extensions: ["pdf", "jpg", "jpeg", "png"],
  },
} as const;

export type FileKind = keyof typeof FILE_KINDS;

export const MAX_FILES_PER_SLOT = 10;

export interface FileLike {
  name: string;
  size: number;
}

export interface FileCheck<T extends FileLike> {
  accepted: T[];
  rejected: { file: T; reason: string }[];
}

export function extensionOf(name: string): string {
  const dot = name.lastIndexOf(".");
  return dot === -1 ? "" : name.slice(dot + 1).toLowerCase();
}

export function formatBytes(bytes: number): string {
  if (bytes < 1024) return `${bytes} B`;
  if (bytes < MB) return `${Math.round(bytes / 1024)} KB`;
  return `${(bytes / MB).toFixed(1)} MB`;
}

/**
 * Split files into accepted and rejected, keeping the slot at or below `maxFiles`
 * once `existing` files already in the slot are counted.
 */
export function checkFiles<T extends FileLike>(
  files: T[],
  kind: FileKind,
  existing = 0,
  maxFiles: number = MAX_FILES_PER_SLOT,
): FileCheck<T> {
  const rule = FILE_KINDS[kind];
  const allowed = rule.extensions as readonly string[];
  const result: FileCheck<T> = { accepted: [], rejected: [] };
  for (const file of files) {
    if (!allowed.includes(extensionOf(file.name))) {
      result.rejected.push({ file, reason: "File type not allowed" });
    } else if (file.size > rule.maxBytes) {
      result.rejected.push({ file, reason: `Larger than ${formatBytes(rule.maxBytes)}` });
    } else if (existing + result.accepted.length >= maxFiles) {
      result.rejected.push({ file, reason: `Limit of ${maxFiles} files reached` });
    } else {
      result.accepted.push(file);
    }
  }
  return result;
}
