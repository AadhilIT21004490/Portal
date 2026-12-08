"use server";

import { revalidatePath } from "next/cache";
import { z } from "zod";
import { fail, ok, zodFieldErrors, type ActionResult } from "@/lib/action-result";
import { requireAdmin } from "@/server/auth/guards";
import {
  archiveNotice,
  archiveNoticeFile,
  NoticeError,
  postNotice,
  updateNotice,
} from "@/server/services/notices";
import { noticeEditSchema, noticeSchema } from "@/server/validation/classes";

/** Notice actions (FR-9.1, FR-9.2). Every one checks the admin first (NFR-1.3). */

const uuid = z.uuid();

async function run(fn: () => Promise<unknown>, message: string): Promise<ActionResult> {
  try {
    await fn();
  } catch (e) {
    if (e instanceof NoticeError) return fail(e.message);
    throw e;
  }
  revalidatePath("/admin", "layout");
  return ok(message);
}

export type PostNoticeResult = ActionResult & { noticeId?: string };

/** Returns the id so the dialog can take attachments next. */
export async function postNoticeAction(form: FormData): Promise<PostNoticeResult> {
  const ctx = await requireAdmin();
  const parsed = noticeSchema.safeParse(Object.fromEntries(form));
  if (!parsed.success) return fail("Check the notice", zodFieldErrors(parsed.error.issues));
  try {
    const r = await postNotice(ctx, parsed.data);
    revalidatePath("/admin", "layout");
    const who = `${r.recipients} student${r.recipients === 1 ? "" : "s"}`;
    return {
      ok: true,
      noticeId: r.id,
      message: parsed.data.email ? `Posted to ${who}; emails are on their way` : `Posted to ${who}`,
    };
  } catch (e) {
    if (e instanceof NoticeError) return fail(e.message);
    throw e;
  }
}

export async function updateNoticeAction(id: string, form: FormData): Promise<ActionResult> {
  const ctx = await requireAdmin();
  if (!uuid.safeParse(id).success) return fail("Notice not found");
  const parsed = noticeEditSchema.safeParse(Object.fromEntries(form));
  if (!parsed.success) return fail("Check the notice", zodFieldErrors(parsed.error.issues));
  return run(() => updateNotice(ctx, id, parsed.data), "Notice saved");
}

export async function archiveNoticeAction(id: string): Promise<ActionResult> {
  const ctx = await requireAdmin();
  if (!uuid.safeParse(id).success) return fail("Notice not found");
  return run(() => archiveNotice(ctx, id), "Notice removed");
}

export async function archiveNoticeFileAction(id: string, fileId: string): Promise<ActionResult> {
  const ctx = await requireAdmin();
  if (!uuid.safeParse(id).success || !uuid.safeParse(fileId).success) return fail("File not found");
  return run(() => archiveNoticeFile(ctx, id, fileId), "Attachment removed");
}

export async function noticeFilesChangedAction(): Promise<ActionResult> {
  await requireAdmin();
  revalidatePath("/admin", "layout");
  return ok();
}
