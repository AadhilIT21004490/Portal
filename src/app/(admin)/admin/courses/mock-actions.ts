"use server";

import { revalidatePath } from "next/cache";
import { z } from "zod";
import { fail, ok, zodFieldErrors, type ActionResult } from "@/lib/action-result";
import { requireAdmin } from "@/server/auth/guards";
import {
  archiveCandidateMaterial,
  archiveMock,
  archiveMockFile,
  MockError,
  saveMock,
  saveScore,
} from "@/server/services/mocks";
import { mockSchema, scoreSchema } from "@/server/validation/mocks";

/** Mock Interview actions (FR-10.3 to FR-10.7). Every one checks the admin first (NFR-1.3). */

const uuid = z.uuid();

async function run<T>(fn: () => Promise<T>, message: (r: T) => string): Promise<ActionResult> {
  try {
    const r = await fn();
    revalidatePath("/admin", "layout");
    return ok(message(r));
  } catch (e) {
    if (e instanceof MockError) return fail(e.message);
    throw e;
  }
}

export async function saveMockAction(
  enrolmentId: string,
  number: number,
  form: FormData,
): Promise<ActionResult> {
  const ctx = await requireAdmin();
  if (!uuid.safeParse(enrolmentId).success) return fail("Candidate not found");
  const parsed = mockSchema.safeParse(Object.fromEntries(form));
  if (!parsed.success) return fail("Check the mock details", zodFieldErrors(parsed.error.issues));
  return run(
    () => saveMock(ctx, enrolmentId, number, parsed.data),
    (r) =>
      r.told
        ? `Mock ${number} saved. The candidate was told in the portal.`
        : `Mock ${number} saved`,
  );
}

export async function archiveMockAction(mockId: string): Promise<ActionResult> {
  const ctx = await requireAdmin();
  if (!uuid.safeParse(mockId).success) return fail("Mock not found");
  return run(
    () => archiveMock(ctx, mockId),
    () => "Mock removed",
  );
}

export async function archiveMockFileAction(mockId: string, fileId: string): Promise<ActionResult> {
  const ctx = await requireAdmin();
  if (!uuid.safeParse(mockId).success || !uuid.safeParse(fileId).success)
    return fail("File not found");
  return run(
    () => archiveMockFile(ctx, mockId, fileId),
    () => "File removed",
  );
}

export async function saveScoreAction(mockId: string, form: FormData): Promise<ActionResult> {
  const ctx = await requireAdmin();
  if (!uuid.safeParse(mockId).success) return fail("Mock not found");
  const parsed = scoreSchema.safeParse(Object.fromEntries(form));
  if (!parsed.success) return fail("Check the scores", zodFieldErrors(parsed.error.issues));
  return run(
    () => saveScore(ctx, mockId, parsed.data),
    () =>
      parsed.data.published
        ? "Score sheet saved and shared with the candidate"
        : "Score sheet saved",
  );
}

export async function archiveCandidateMaterialAction(
  enrolmentId: string,
  fileId: string,
): Promise<ActionResult> {
  const ctx = await requireAdmin();
  if (!uuid.safeParse(enrolmentId).success || !uuid.safeParse(fileId).success)
    return fail("File not found");
  return run(
    () => archiveCandidateMaterial(ctx, enrolmentId, fileId),
    () => "File removed",
  );
}

/** After an upload: refresh the pages that show it (a report upload also marks it Sent). */
export async function mockFilesChangedAction(): Promise<ActionResult> {
  await requireAdmin();
  revalidatePath("/admin", "layout");
  return ok();
}
