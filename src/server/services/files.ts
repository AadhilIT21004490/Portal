import "server-only";
import { randomUUID } from "node:crypto";
import { z } from "zod";
import { checkFiles, extensionOf } from "@/lib/files";
import type { RequestContext } from "@/server/auth/guards";
import { prisma, writeAudit } from "@/server/db";
import {
  canApplicantUpload,
  canUpload,
  ownerRule,
  readAccess,
  storageKeyFor,
} from "@/server/files-policy";
import { hitRateLimit } from "@/server/rate-limit";
import { reportUploaded } from "@/server/services/mocks";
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
  payment_receipt: async (id) =>
    uuid.safeParse(id).success &&
    !!(await prisma.payment.findFirst({
      where: { id, archivedAt: null, enrolment: { archivedAt: null } },
      select: { id: true },
    })),
  class_material: async (id) =>
    uuid.safeParse(id).success &&
    !!(await prisma.classSession.findFirst({
      where: { id, archivedAt: null, batch: { archivedAt: null } },
      select: { id: true },
    })),
  notice_attachment: async (id) =>
    uuid.safeParse(id).success &&
    !!(await prisma.notice.findFirst({ where: { id, archivedAt: null }, select: { id: true } })),
  syllabus_material: async (id) =>
    uuid.safeParse(id).success &&
    !!(await prisma.syllabusItem.findFirst({
      where: { id, archivedAt: null, course: { archivedAt: null } },
      select: { id: true },
    })),
  mock_file: (id) => liveMock(id),
  mock_report: (id) => liveMock(id),
  candidate_material: async (id) =>
    uuid.safeParse(id).success &&
    !!(await prisma.enrolment.findFirst({
      where: { id, archivedAt: null, batch: { archivedAt: null } },
      select: { id: true },
    })),
  assessment_paper: async (id) =>
    uuid.safeParse(id).success &&
    !!(await prisma.assessment.findFirst({
      where: { id, archivedAt: null, batch: { archivedAt: null } },
      select: { id: true },
    })),
  submission_file: (id) => liveSubmission(id),
  marked_script: (id) => liveSubmission(id),
  expense_receipt: async (id) =>
    uuid.safeParse(id).success &&
    !!(await prisma.expense.findFirst({ where: { id, archivedAt: null }, select: { id: true } })),
};

async function liveMock(id: string) {
  return (
    uuid.safeParse(id).success &&
    !!(await prisma.mock.findFirst({
      where: { id, archivedAt: null, enrolment: { archivedAt: null } },
      select: { id: true },
    }))
  );
}

async function liveSubmission(id: string) {
  return (
    uuid.safeParse(id).success &&
    !!(await prisma.submission.findFirst({
      where: { id, archivedAt: null, assessment: { archivedAt: null } },
      select: { id: true },
    }))
  );
}

/** Work that follows a finished upload: a mock report marks the report Sent (FR-10.4). */
const AFTER_READY: Record<
  string,
  (ctx: RequestContext, file: { id: string; ownerId: string | null }) => Promise<void>
> = {
  mock_report: (ctx, f) => reportUploaded(ctx, f.ownerId!, f.id),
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
  } else if (rule.owner === "draft") {
    // A signed-in draft (student receipts): the browser's random key groups the files.
    if (!data.ownerId || !uuid.safeParse(data.ownerId).success)
      throw new UploadRejected("Upload not ready: reload the page and try again");
    // Draft keys are free to make, so cap how much one student can upload (NFR-1.6).
    if (!(await hitRateLimit(`upload:${ctx.user.id}`, 30, 60 * 60)))
      throw new UploadRejected("Too many uploads. Try again in an hour.");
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
  await AFTER_READY[ready.ownerType]?.(ctx, ready);
  return {
    id: ready.id,
    name: ready.name,
    size: ready.size,
    mime: ready.mime,
    ownerType: ready.ownerType,
    ownerId: ready.ownerId,
  };
}

/** Active enrolments of a student user, with batch and course. */
const activeEnrolment = (userId: string) => ({
  status: "active" as const,
  archivedAt: null,
  student: { userId, archivedAt: null },
});

/**
 * NFR-1.3: may this student read a "related" file? Each owner type checks
 * that the record is theirs: their own payment, a class of a batch they are
 * enrolled in, a syllabus of their course, a notice that reaches them.
 */
const STUDENT_CAN_READ: Record<
  string,
  (
    userId: string,
    file: { ownerId: string | null; uploadedById: string | null },
  ) => Promise<boolean>
> = {
  payment_receipt: async (userId, f) =>
    !!f.ownerId &&
    !!(await prisma.payment.findFirst({
      where: {
        id: f.ownerId,
        archivedAt: null,
        enrolment: { archivedAt: null, student: { userId } },
      },
      select: { id: true },
    })),
  student_receipt_draft: async (userId, f) => f.uploadedById === userId,
  class_material: async (userId, f) =>
    !!f.ownerId &&
    !!(await prisma.classSession.findFirst({
      where: {
        id: f.ownerId,
        archivedAt: null,
        batch: { archivedAt: null, enrolments: { some: activeEnrolment(userId) } },
      },
      select: { id: true },
    })),
  syllabus_material: async (userId, f) =>
    !!f.ownerId &&
    !!(await prisma.syllabusItem.findFirst({
      where: {
        id: f.ownerId,
        archivedAt: null,
        course: {
          archivedAt: null,
          batches: { some: { archivedAt: null, enrolments: { some: activeEnrolment(userId) } } },
        },
      },
      select: { id: true },
    })),
  mock_report: async (userId, f) =>
    !!f.ownerId &&
    !!(await prisma.mock.findFirst({
      where: {
        id: f.ownerId,
        archivedAt: null,
        reportSentAt: { not: null },
        enrolment: activeEnrolment(userId),
      },
      select: { id: true },
    })),
  candidate_material: async (userId, f) =>
    !!f.ownerId &&
    !!(await prisma.enrolment.findFirst({
      where: { id: f.ownerId, ...activeEnrolment(userId) },
      select: { id: true },
    })),
  assessment_paper: async (userId, f) =>
    !!f.ownerId &&
    !!(await prisma.assessment.findFirst({
      where: {
        id: f.ownerId,
        archivedAt: null,
        batch: { archivedAt: null, enrolments: { some: activeEnrolment(userId) } },
      },
      select: { id: true },
    })),
  submission_draft: async (userId, f) => f.uploadedById === userId,
  submission_file: (userId, f) => ownSubmission(userId, f.ownerId),
  marked_script: (userId, f) => ownSubmission(userId, f.ownerId),
  notice_attachment: async (userId, f) => {
    if (!f.ownerId) return false;
    const notice = await prisma.notice.findFirst({
      where: { id: f.ownerId, archivedAt: null },
      select: { audience: true, courseId: true, batchId: true },
    });
    if (!notice) return false;
    const batch =
      notice.audience === "batch"
        ? { id: notice.batchId! }
        : notice.audience === "course"
          ? { courseId: notice.courseId! }
          : {};
    return !!(await prisma.enrolment.findFirst({
      where: { ...activeEnrolment(userId), batch: { archivedAt: null, ...batch } },
      select: { id: true },
    }));
  },
};

async function ownSubmission(userId: string, submissionId: string | null) {
  return (
    !!submissionId &&
    !!(await prisma.submission.findFirst({
      where: { id: submissionId, archivedAt: null, enrolment: activeEnrolment(userId) },
      select: { id: true },
    }))
  );
}

/** Whether this user may open the file (pure role rule, then the record check for students). */
export async function mayReadFile(
  user: { id: string; role: "admin" | "student" },
  file: { ownerType: string; ownerId: string | null; uploadedById: string | null },
) {
  const access = readAccess(user.role, file.ownerType);
  if (access !== "related") return access === "allow";
  const check = STUDENT_CAN_READ[file.ownerType];
  return !!check && (await check(user.id, file));
}

/** Short-lived signed URL for a file this user may read. Null means "not found" to the caller. */
export async function fileDownloadUrl(ctx: RequestContext, fileId: string, inline = true) {
  const file = await prisma.file.findUnique({ where: { id: fileId } });
  if (!file || file.archivedAt || file.status !== "ready") return null;
  if (!(await mayReadFile(ctx.user, file))) return null;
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

// ---------------------------------------------------------------------------
// Applicant uploads (public registration form, FR-16.6, FR-12.3)
// ---------------------------------------------------------------------------

export const publicPresignSchema = z.object({
  ownerType: z.string().min(1).max(50),
  /** The form's random draft key; files stay under it until the form is submitted. */
  ownerId: z.uuid(),
  name: z.string().trim().min(1).max(200),
  size: z.number().int().positive(),
});

/**
 * Presign an upload for someone with no account. Limits: 30 uploads per IP per
 * hour, the owner type's file count per draft, and no uploads to a draft that
 * was already submitted.
 */
export async function startApplicantUpload(
  input: z.infer<typeof publicPresignSchema>,
  ip: string | null,
) {
  const data = publicPresignSchema.parse(input);
  const rule = ownerRule(data.ownerType);
  if (!rule || !canApplicantUpload(data.ownerType))
    throw new UploadRejected("You cannot upload files here");
  if (!(await hitRateLimit(`reg:upload:${ip ?? "unknown"}`, 30, 60 * 60)))
    throw new UploadRejected("Too many uploads from this network. Try again in an hour.");
  if (await prisma.registration.findUnique({ where: { draftKey: data.ownerId } }))
    throw new UploadRejected("This form was already submitted");

  // Count pending uploads too, so a draft cannot pile up abandoned objects.
  const existing = await prisma.file.count({
    where: { ownerType: data.ownerType, ownerId: data.ownerId, archivedAt: null },
  });
  const { rejected } = checkFiles(
    [{ name: data.name, size: data.size }],
    rule.kind,
    existing,
    rule.maxFiles,
  );
  if (rejected.length) throw new UploadRejected(rejected[0]!.reason);

  const mime = MIME_BY_EXT[extensionOf(data.name)] ?? "application/octet-stream";
  const id = randomUUID();
  const storageKey = storageKeyFor(data.ownerType, id, data.name);
  const uploadUrl = await presignPut(storageKey, mime, data.size);
  await prisma.file.create({
    data: {
      id,
      ownerType: data.ownerType,
      ownerId: data.ownerId,
      kind: "file",
      status: "pending",
      storageKey,
      name: data.name,
      mime,
      size: data.size,
    },
  });
  return { fileId: id, uploadUrl, headers: { "Content-Type": mime } };
}

/** Find an applicant's own file: it must sit under their draft key and not be submitted yet. */
async function applicantFile(fileId: string, draftKey: string) {
  const file = await prisma.file.findUnique({ where: { id: fileId } });
  if (
    !file ||
    file.ownerId !== draftKey ||
    file.uploadedById !== null ||
    file.archivedAt ||
    !canApplicantUpload(file.ownerType)
  )
    throw new UploadRejected("Upload not found");
  return file;
}

export async function finishApplicantUpload(fileId: string, draftKey: string, ip: string | null) {
  const file = await applicantFile(fileId, draftKey);
  if (file.status !== "pending" || !file.storageKey) throw new UploadRejected("Upload not found");
  const size = await objectSize(file.storageKey);
  if (size === null || size !== file.size)
    throw new UploadRejected("The file did not finish uploading");
  const ready = await prisma.file.update({ where: { id: fileId }, data: { status: "ready" } });
  await writeAudit(
    { userId: null, ip },
    {
      action: "upload",
      entity: "File",
      entityId: ready.id,
      after: { ownerType: ready.ownerType, name: ready.name },
    },
  );
  return { id: ready.id, name: ready.name, size: ready.size };
}

/** The applicant removes a file they uploaded by mistake (archived, never deleted). */
export async function discardApplicantUpload(fileId: string, draftKey: string) {
  await applicantFile(fileId, draftKey);
  await prisma.file.update({ where: { id: fileId }, data: { archivedAt: new Date() } });
}
