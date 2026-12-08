import "server-only";
import type { Prisma } from "@/generated/prisma/client";
import type { RequestContext } from "@/server/auth/guards";
import { later } from "@/server/background";
import { prisma } from "@/server/db";
import { sendTemplate } from "@/server/email/send";
import { env } from "@/server/env";
import { notify } from "@/server/services/notifications";
import type { NoticeInput } from "@/server/validation/classes";

/**
 * Notices to every student, one course or one batch (FR-9.1, FR-9.2). A notice
 * reaches students with an active enrolment in a live batch of its audience.
 */

export class NoticeError extends Error {}

export const NOTICE_ATTACHMENT = "notice_attachment";
export const NOTICE_PAGE_SIZE = 30;
export const STUDENT_NOTICES_LINK = "/portal/notices";

const live = { archivedAt: null };

type Target = {
  audience: "all" | "course" | "batch";
  courseId: string | null;
  batchId: string | null;
};

/** Students a notice reaches: one row per user, even with several enrolments. */
export async function noticeRecipients(t: Target) {
  const batch: Prisma.BatchWhereInput = { archivedAt: null, course: { archivedAt: null } };
  if (t.audience === "course") batch.courseId = t.courseId!;
  if (t.audience === "batch") batch.id = t.batchId!;
  const rows = await prisma.enrolment.findMany({
    where: {
      status: "active",
      ...live,
      batch,
      student: { archivedAt: null, user: { active: true, archivedAt: null } },
    },
    select: {
      student: { select: { fullName: true, user: { select: { id: true, email: true } } } },
    },
  });
  const byUser = new Map<string, { userId: string; email: string; name: string }>();
  for (const r of rows)
    byUser.set(r.student.user.id, {
      userId: r.student.user.id,
      email: r.student.user.email,
      name: r.student.fullName,
    });
  return [...byUser.values()];
}

async function checkTarget(input: NoticeInput) {
  if (input.audience === "all") return;
  const course = await prisma.course.findFirst({
    where: { id: input.courseId!, ...live },
    select: { id: true },
  });
  if (!course) throw new NoticeError("Course not found");
  if (input.audience === "batch") {
    const batch = await prisma.batch.findFirst({
      where: { id: input.batchId!, courseId: input.courseId!, ...live },
      select: { id: true },
    });
    if (!batch) throw new NoticeError("Batch not found");
  }
}

/**
 * FR-9.1, FR-9.2: post a notice. Students it reaches get a portal
 * notification at once; with email, the emails go out just after the response
 * and the notice records when they finished and how many were sent.
 */
export async function postNotice(ctx: RequestContext, input: NoticeInput) {
  await checkTarget(input);
  const notice = await ctx.db.notice.create({
    data: {
      audience: input.audience,
      courseId: input.courseId,
      batchId: input.batchId,
      title: input.title,
      body: input.body,
      emailRequested: input.email,
      postedById: ctx.user.id,
    },
  });
  const recipients = await noticeRecipients(input);
  await notify(
    recipients.map((r) => r.userId),
    { type: "notice", title: `New notice: ${input.title}`, link: STUDENT_NOTICES_LINK },
  );
  if (input.email) {
    const url = `${env().APP_URL}${STUDENT_NOTICES_LINK}`;
    later(`notice ${notice.id} emails`, async () => {
      let sent = 0;
      for (const r of recipients) {
        try {
          await sendTemplate("new_notice", r.email, {
            name: r.name,
            title: input.title,
            action_url: url,
          });
          sent++;
        } catch (e) {
          console.error(`[notices] email for notice ${notice.id} failed`, e);
        }
      }
      // System write: the post itself is already audited.
      await prisma.notice.update({
        where: { id: notice.id },
        data: { emailedAt: new Date(), emailCount: sent },
      });
    });
  }
  return { id: notice.id, recipients: recipients.length };
}

export async function updateNotice(
  ctx: RequestContext,
  id: string,
  input: { title: string; body: string },
) {
  const found = await prisma.notice.findFirst({ where: { id, ...live }, select: { id: true } });
  if (!found) throw new NoticeError("Notice not found");
  await ctx.db.notice.update({ where: { id }, data: input });
}

/** Archive a notice and its attachments (NFR-5.3). */
export async function archiveNotice(ctx: RequestContext, id: string) {
  const found = await prisma.notice.findFirst({ where: { id, ...live }, select: { id: true } });
  if (!found) throw new NoticeError("Notice not found");
  const now = new Date();
  await ctx.db.notice.update({ where: { id }, data: { archivedAt: now } });
  await ctx.db.file.updateMany({
    where: { ownerType: NOTICE_ATTACHMENT, ownerId: id, ...live },
    data: { archivedAt: now },
  });
}

export async function archiveNoticeFile(ctx: RequestContext, noticeId: string, fileId: string) {
  const file = await prisma.file.findFirst({
    where: { id: fileId, ownerType: NOTICE_ATTACHMENT, ownerId: noticeId, ...live },
    select: { id: true },
  });
  if (!file) throw new NoticeError("File not found");
  await ctx.db.file.update({ where: { id: fileId }, data: { archivedAt: new Date() } });
}

export interface NoticeFilters {
  /** Notices a batch's students see: everyone's, their course's and their batch's. */
  forBatch?: { courseId: string; batchId: string };
  audience?: "all" | "course" | "batch";
  courseId?: string;
  page?: number;
}

/** Newest first, with audience names, attachments and the recipient count. */
export async function listNotices(f: NoticeFilters = {}) {
  const where: Prisma.NoticeWhereInput = { ...live };
  if (f.forBatch) {
    where.OR = [
      { audience: "all" },
      { audience: "course", courseId: f.forBatch.courseId },
      { audience: "batch", batchId: f.forBatch.batchId },
    ];
  } else {
    if (f.audience) where.audience = f.audience;
    if (f.courseId) where.courseId = f.courseId;
  }
  const page = Math.max(1, f.page ?? 1);
  const [total, rows] = await Promise.all([
    prisma.notice.count({ where }),
    prisma.notice.findMany({
      where,
      orderBy: { createdAt: "desc" },
      skip: (page - 1) * NOTICE_PAGE_SIZE,
      take: NOTICE_PAGE_SIZE,
      include: {
        course: { select: { name: true, code: true } },
        batch: { select: { code: true } },
        postedBy: { select: { name: true } },
      },
    }),
  ]);
  const files = rows.length
    ? await prisma.file.findMany({
        where: {
          ownerType: NOTICE_ATTACHMENT,
          ownerId: { in: rows.map((r) => r.id) },
          status: "ready",
          ...live,
        },
        orderBy: { createdAt: "asc" },
        select: { id: true, ownerId: true, name: true, size: true },
      })
    : [];
  return {
    total,
    page,
    pageCount: Math.max(1, Math.ceil(total / NOTICE_PAGE_SIZE)),
    rows: rows.map((r) => ({
      ...r,
      audienceLabel:
        r.audience === "all"
          ? "All students"
          : r.audience === "course"
            ? `${r.course?.name ?? "Course"} (all batches)`
            : `${r.course?.code ?? ""} ${r.batch?.code ?? ""}`.trim(),
      files: files.filter((x) => x.ownerId === r.id),
    })),
  };
}
