"use server";

import { z } from "zod";
import { clientIp } from "@/server/auth/client-ip";
import { prisma } from "@/server/db";
import { RegistrationError, submitRegistration } from "@/server/services/registrations";
import { verifyTurnstile } from "@/server/turnstile";

/**
 * Public registration submit (FR-16.1: no sign-in). The one Server Action
 * without requireAdmin()/requireOwnStudent(): it is protected instead by the
 * CAPTCHA, IP rate limits, the open-batch check and full server validation.
 */

export type SubmitResult =
  { ok: true } | { ok: false; error: string; fieldErrors?: Record<string, string> };

const ids = z.object({ batchId: z.uuid(), draftKey: z.uuid() });

export async function submitRegistrationAction(form: FormData): Promise<SubmitResult> {
  const parsedIds = ids.safeParse({ batchId: form.get("batchId"), draftKey: form.get("draftKey") });
  if (!parsedIds.success) return { ok: false, error: "This form is out of date. Reload the page." };
  const ip = await clientIp();

  if (!(await verifyTurnstile(String(form.get("cf-turnstile-response") ?? "") || null, ip)))
    return { ok: false, error: "Please complete the security check and try again." };

  const batch = await prisma.batch.findFirst({
    where: {
      id: parsedIds.data.batchId,
      archivedAt: null,
      status: { not: "completed" },
      course: { archivedAt: null },
    },
    include: { course: true },
  });
  if (!batch) return { ok: false, error: "Registration for this batch is closed." };

  const raw: Record<string, unknown> = {};
  for (const [k, v] of form.entries()) if (typeof v === "string") raw[k] = v;
  try {
    const r = await submitRegistration({ batch, draftKey: parsedIds.data.draftKey, raw, ip });
    if (!r.ok)
      return { ok: false, error: "Check the highlighted answers", fieldErrors: r.fieldErrors };
    return { ok: true };
  } catch (e) {
    if (e instanceof RegistrationError) return { ok: false, error: e.message };
    throw e;
  }
}
