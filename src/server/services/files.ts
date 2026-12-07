import "server-only";
import { randomUUID } from "node:crypto";
import { z } from "zod";
import { checkFiles, extensionOf } from "@/lib/files";
import type { RequestContext } from "@/server/auth/guards";
import { prisma, writeAudit } from "@/server/db";
import { canRead, canUpload, ownerRule, storageKeyFor } from "@/server/files-policy";
import { objectSize, presignGet, presignPut } from "@/server/storage/s3";

/** Browser-direct uploads with presigned URLs (NFR-1.5, NFR-2.3). */

const MIME_BY_EXT: Record<string, string> = {
  pdf: "application/pdf",
  doc: "application/msword",
  docx: "application/vnd.openxmlformats-officedocument.wordprocessingml.document",
  ppt: "application/vnd.ms-powerpoint",
  pptx: "application/vnd.openxmlformats-officedocument.presentationml.presentation",
  xls: "application/vnd.ms-excel",
  xlsx: "application/vnd.openxmlformats-officedocument.spreadsheetml.sheet",
  csv: "text/csv",
  jpg: "image/jpeg",
  jpeg: "image/jpeg",
  png: "image/png",
  webp: "image/webp",
  gif: "image/gif",
  zip: "application/zip",
};

export const presignInputSchema = z.object({
  ownerType: z.string().min(1).max(50),
  ownerId: z.string().max(100).nullable().optional(),
  name: z.string().trim().min(1).max(200),
  size: z.number().int().positive(),
});

export class UploadRejected extends Error {}

const uuid = z.uuid();

/** For owner types with owner "required": does the owning record exist? */
const OWNER_EXISTS: Record<string, (id: string) => Promise<boolean>> = {
  syllabus_material: async (id) =>
    uuid.safeParse(id).success &&
    !!(await prisma.syllabusItem.findFirst({
      where: { id, archivedAt: null, course: { archivedAt: null } },
      select: { id: true },
    })),
};

export async function startUpload(ctx: RequestContext, input: z.infer<typeof presignInputSchema>) {
  const data = presignInputSchema.parse(input);
  const rule = ownerRule(data.ownerType);
  if (!rule || !canUpload(ctx.user.role, data.ownerType))
    throw new UploadRejected("You cannot upload files here");
  if (rule.owner === "required") {
    const exists = OWNER_EXISTS[data.ownerType];
    if (!data.ownerId || !exists || !(await exists(data.ownerId)))
      throw new UploadRejected("The record for this upload was not found");
  } else if (data.ownerId) {
    throw new UploadRejected("This upload does not take an owner");
  }

  const existing = await prisma.file.count({
    where: {
      ownerType: data.ownerType,
      ownerId: data.ownerId ?? null,
      status: "ready",
      archivedAt: null,
    },
  });
  // Single-file slots (maxFiles 1) are replaced, not blocked.
  const counted = rule.maxFiles === 1 ? 0 : existing;
  const { rejected } = checkFiles(
    [{ name: data.name, size: data.size }],
    rule.kind,
    counted,
    rule.maxFiles,
  );
  if (rejected.length) throw new UploadRejected(rejected[0]!.reason);

  // The content type is derived from the extension, never trusted from the browser.
  const mime = MIME_BY_EXT[extensionOf(data.name)] ?? "application/octet-stream";
  const id = randomUUID();
  const storageKey = storageKeyFor(data.ownerType, id, data.name);
  const uploadUrl = await presignPut(storageKey, mime, data.size);
  await prisma.file.create({
    data: {
      id,
      ownerType: data.ownerType,
      ownerId: data.ownerId ?? null,
      kind: "file",
      status: "pending",
      storageKey,
      name: data.name,
      mime,
      size: data.size,
      uploadedById: ctx.user.id,
    },
  });
  return { fileId: id, uploadUrl, headers: { "Content-Type": mime } };
}

/** Confirm the object arrived with the promised size, then mark the file ready (audited). */
export async function finishUpload(ctx: RequestContext, fileId: string) {
  const file = await prisma.file.findUnique({ where: { id: fileId } });
  if (!file || file.uploadedById !== ctx.user.id || file.status !== "pending" || !file.storageKey) {
    throw new UploadRejected("Upload not found");
  }
  const size = await objectSize(file.storageKey);
  if (size === null || size !== file.size)
    throw new UploadRejected("The file did not finish uploading");
  const ready = await ctx.db.file.update({ where: { id: fileId }, data: { status: "ready" } });
  return {
    id: ready.id,
    name: ready.name,
    size: ready.size,
    mime: ready.mime,
    ownerType: ready.ownerType,
    ownerId: ready.ownerId,
  };
}

/** Short-lived signed URL for a file this user may read. Null means "not found" to the caller. */
export async function fileDownloadUrl(ctx: RequestContext, fileId: string, inline = true) {
  const file = await prisma.file.findUnique({ where: { id: fileId } });
  if (!file || file.archivedAt || file.status !== "ready") return null;
  if (!canRead(ctx.user.role, file.ownerType)) return null;
  if (file.kind === "link") return file.url;
  await writeAudit(
    { userId: ctx.user.id, ip: ctx.ip },
    { action: "download", entity: "File", entityId: file.id },
  );
  return presignGet(file.storageKey!, file.name, inline);
}

export async function getFileMeta(fileId: string) {
  const file = await prisma.file.findUnique({ where: { id: fileId } });
  return file && !file.archivedAt && file.status === "ready" ? file : null;
}
