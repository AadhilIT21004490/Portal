"use client";

import * as React from "react";
import { CheckCircle2, CircleAlert } from "lucide-react";
import { DropZone } from "@/components/kit/drop-zone";
import type { FileKind } from "@/lib/files";

export interface UploadedFile {
  id: string;
  name: string;
  size: number | null;
}

interface Item {
  key: string;
  name: string;
  progress: number;
  state: "uploading" | "done" | "error";
  error?: string;
}

function putWithProgress(
  url: string,
  file: File,
  headers: Record<string, string>,
  onProgress: (pct: number) => void,
) {
  return new Promise<void>((resolve, reject) => {
    const xhr = new XMLHttpRequest();
    xhr.open("PUT", url);
    for (const [k, v] of Object.entries(headers)) xhr.setRequestHeader(k, v);
    xhr.upload.onprogress = (e) =>
      e.lengthComputable && onProgress(Math.round((e.loaded / e.total) * 100));
    xhr.onload = () =>
      xhr.status >= 200 && xhr.status < 300
        ? resolve()
        : reject(new Error(`Upload failed (${xhr.status})`));
    xhr.onerror = () => reject(new Error("Network error during upload"));
    xhr.send(file);
  });
}

async function postJson<T>(url: string, body: unknown): Promise<T> {
  const res = await fetch(url, {
    method: "POST",
    headers: { "Content-Type": "application/json" },
    body: JSON.stringify(body),
  });
  const data = (await res.json().catch(() => ({}))) as T & { error?: string };
  if (!res.ok) throw new Error(data.error ?? "Upload failed");
  return data;
}

/**
 * Upload straight from the browser to private storage with a progress bar
 * (NFR-1.5, NFR-2.3): presign, PUT, then confirm. The server re-checks type,
 * size and permission at each step.
 */
export function FileUploader({
  ownerType,
  ownerId,
  kind = "material",
  maxFiles,
  existingCount = 0,
  label,
  onUploaded,
  presignUrl = "/api/uploads/presign",
  completeUrl = "/api/uploads/complete",
  completeExtra,
  hideDone = false,
  resolveOwnerId,
}: {
  ownerType: string;
  ownerId?: string | null;
  kind?: FileKind;
  maxFiles?: number;
  existingCount?: number;
  label?: string;
  onUploaded?: (file: UploadedFile) => void | Promise<void>;
  /** Public registration uploads use their own endpoints (no sign-in). */
  presignUrl?: string;
  completeUrl?: string;
  /** Extra fields for the complete call, e.g. the draft key. */
  completeExtra?: Record<string, string>;
  /** Drop finished rows from this list when the parent shows uploaded files itself. */
  hideDone?: boolean;
  /** Creates the owner record on the first upload (an empty class slot, FR-5.3). Called once. */
  resolveOwnerId?: () => Promise<string>;
}) {
  const [items, setItems] = React.useState<Item[]>([]);
  const ownerPromise = React.useRef<Promise<string> | null>(null);
  function owner(): Promise<string | null> {
    if (ownerId || !resolveOwnerId) return Promise.resolve(ownerId ?? null);
    ownerPromise.current ??= resolveOwnerId().catch((e) => {
      ownerPromise.current = null;
      throw e;
    });
    return ownerPromise.current;
  }
  const update = (key: string, patch: Partial<Item>) =>
    setItems((prev) => prev.map((i) => (i.key === key ? { ...i, ...patch } : i)));

  async function upload(file: File) {
    const key = `${file.name}-${file.size}-${Date.now()}-${Math.random()}`;
    setItems((prev) => [...prev, { key, name: file.name, progress: 0, state: "uploading" }]);
    try {
      const start = await postJson<{
        fileId: string;
        uploadUrl: string;
        headers: Record<string, string>;
      }>(presignUrl, {
        ownerType,
        ownerId: await owner(),
        name: file.name,
        size: file.size,
      });
      await putWithProgress(start.uploadUrl, file, start.headers, (p) =>
        update(key, { progress: p }),
      );
      const done = await postJson<UploadedFile>(completeUrl, {
        fileId: start.fileId,
        ...completeExtra,
      });
      if (hideDone) setItems((prev) => prev.filter((i) => i.key !== key));
      else update(key, { state: "done", progress: 100 });
      await onUploaded?.(done);
    } catch (e) {
      update(key, { state: "error", error: e instanceof Error ? e.message : "Upload failed" });
    }
  }

  const uploading = items.filter((i) => i.state === "uploading").length;
  return (
    <div className="grid gap-3">
      <DropZone
        kind={kind}
        maxFiles={maxFiles}
        existingCount={existingCount + uploading}
        label={label}
        onFiles={(files) => files.forEach((f) => void upload(f))}
      />
      {items.length > 0 && (
        <ul className="grid gap-2" aria-live="polite">
          {items.map((i) => (
            <li key={i.key} className="rounded-lg border border-line bg-white px-3 py-2 text-sm">
              <div className="flex items-center justify-between gap-2">
                <span className="truncate">{i.name}</span>
                {i.state === "done" && (
                  <CheckCircle2 className="size-4 shrink-0 text-success" aria-label="Uploaded" />
                )}
                {i.state === "error" && (
                  <CircleAlert className="size-4 shrink-0 text-danger" aria-hidden />
                )}
                {i.state === "uploading" && (
                  <span className="shrink-0 text-xs text-muted tabular-nums">{i.progress}%</span>
                )}
              </div>
              {i.state === "uploading" && (
                <div
                  className="mt-1.5 h-1.5 overflow-hidden rounded-full bg-primary-50"
                  role="progressbar"
                  aria-valuenow={i.progress}
                  aria-valuemin={0}
                  aria-valuemax={100}
                  aria-label={`Uploading ${i.name}`}
                >
                  <div
                    className="h-full bg-primary transition-[width]"
                    style={{ width: `${i.progress}%` }}
                  />
                </div>
              )}
              {i.error && <p className="mt-1 text-xs text-danger">{i.error}</p>}
            </li>
          ))}
        </ul>
      )}
    </div>
  );
}
