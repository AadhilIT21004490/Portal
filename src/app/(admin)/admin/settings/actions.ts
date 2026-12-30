"use server";

import { revalidatePath } from "next/cache";
import { z } from "zod";
import { fail, ok, zodFieldErrors, type ActionResult } from "@/lib/action-result";
import { requireAdmin } from "@/server/auth/guards";
import { EMAIL_TEMPLATES, isTemplateKey } from "@/server/email/templates";
import {
  addExchangeRate,
  archiveExchangeRate,
  decideHeldRate,
  FOREIGN_CURRENCIES,
  rateInputSchema,
  setRateMode,
  updateRatesFromFeed,
} from "@/server/services/exchange-rates";
import { getFileMeta } from "@/server/services/files";
import {
  contactSchema,
  getTemplateOverrides,
  taxRateSchema,
  templateOverrideSchema,
  writeSetting,
} from "@/server/services/settings";

/** Settings actions (FR-8.3, FR-14.1). Each runs requireAdmin and writes through the audited client. */

export async function saveTaxRateAction(
  _p: ActionResult | null,
  form: FormData,
): Promise<ActionResult> {
  const ctx = await requireAdmin();
  const parsed = taxRateSchema.safeParse({ percent: form.get("percent") });
  if (!parsed.success) return fail("Check the tax rate", zodFieldErrors(parsed.error.issues));
  await writeSetting(ctx.db, "tax_rate", parsed.data);
  revalidatePath("/admin", "layout");
  return ok("Tax rate saved");
}

export async function saveContactAction(
  _p: ActionResult | null,
  form: FormData,
): Promise<ActionResult> {
  const ctx = await requireAdmin();
  const parsed = contactSchema.safeParse(Object.fromEntries(form));
  if (!parsed.success)
    return fail("Check the highlighted fields", zodFieldErrors(parsed.error.issues));
  await writeSetting(ctx.db, "contact", parsed.data);
  revalidatePath("/", "layout");
  return ok("Contact details saved");
}

export async function addRateAction(form: FormData): Promise<ActionResult> {
  const ctx = await requireAdmin();
  const parsed = rateInputSchema.safeParse(Object.fromEntries(form));
  if (!parsed.success)
    return fail(
      parsed.error.issues[0]?.message ?? "Check the rate",
      zodFieldErrors(parsed.error.issues),
    );
  await addExchangeRate(ctx.db, parsed.data);
  revalidatePath("/admin/settings/exchange-rates");
  return ok(`${parsed.data.currency} rate saved. ${parsed.data.currency} is now set to Manual`);
}

export async function archiveRateAction(id: string): Promise<ActionResult> {
  const ctx = await requireAdmin();
  if (!z.uuid().safeParse(id).success) return fail("Rate not found");
  await archiveExchangeRate(ctx.db, id);
  revalidatePath("/admin/settings/exchange-rates");
  return ok("Rate removed from the list");
}

export async function updateRatesNowAction(): Promise<ActionResult> {
  const ctx = await requireAdmin();
  const r = await updateRatesFromFeed(ctx.db);
  revalidatePath("/admin/settings/exchange-rates");
  if (!r.ok) return fail(`${r.error}. The last saved rates stay in use.`);
  const parts = [
    r.updated.length && `Updated: ${r.updated.join(", ")}`,
    r.held.length && `Needs checking: ${r.held.join(", ")}`,
  ].filter(Boolean);
  return ok(parts.length ? parts.join(". ") : "Rates are already up to date");
}

export async function setRateModeAction(
  currency: string,
  automatic: boolean,
): Promise<ActionResult> {
  const ctx = await requireAdmin();
  if (!FOREIGN_CURRENCIES.some((c) => c === currency) || typeof automatic !== "boolean")
    return fail("Unknown currency");
  await setRateMode(ctx.db, currency, automatic);
  revalidatePath("/admin/settings/exchange-rates");
  return ok(`${currency} is now ${automatic ? "automatic" : "manual"}`);
}

export async function decideHeldRateAction(id: string, accept: boolean): Promise<ActionResult> {
  const ctx = await requireAdmin();
  if (!z.uuid().safeParse(id).success || typeof accept !== "boolean") return fail("Rate not found");
  const done = await decideHeldRate(ctx.db, id, accept);
  revalidatePath("/admin/settings/exchange-rates");
  if (!done) return fail("This rate is no longer waiting. Reload the page.");
  return ok(accept ? "New rate accepted" : "New rate dismissed");
}

export async function saveTemplateAction(
  _p: ActionResult | null,
  form: FormData,
): Promise<ActionResult> {
  const ctx = await requireAdmin();
  const key = String(form.get("key") ?? "");
  if (!isTemplateKey(key)) return fail("Unknown template");
  const parsed = templateOverrideSchema.safeParse({
    subject: form.get("subject"),
    body: form.get("body"),
  });
  if (!parsed.success)
    return fail("Subject and body are required", zodFieldErrors(parsed.error.issues));
  const overrides = { ...(await getTemplateOverrides()) };
  const def = EMAIL_TEMPLATES[key];
  if (parsed.data.subject === def.subject && parsed.data.body === def.body) delete overrides[key];
  else overrides[key] = parsed.data;
  await writeSetting(ctx.db, "email_templates", overrides);
  revalidatePath("/admin/settings/email-templates");
  return ok("Template saved");
}

export async function resetTemplateAction(key: string): Promise<ActionResult> {
  const ctx = await requireAdmin();
  if (!isTemplateKey(key)) return fail("Unknown template");
  const overrides = { ...(await getTemplateOverrides()) };
  delete overrides[key];
  await writeSetting(ctx.db, "email_templates", overrides);
  revalidatePath("/admin/settings/email-templates");
  return ok("Template reset to the default");
}

export async function setPolicyDocumentAction(fileId: string): Promise<ActionResult> {
  const ctx = await requireAdmin();
  if (!z.uuid().safeParse(fileId).success) return fail("File not found");
  const file = await getFileMeta(fileId);
  if (!file || file.ownerType !== "policy_document") return fail("File not found");
  await writeSetting(ctx.db, "policy_document", { fileId });
  revalidatePath("/admin/settings/documents");
  return ok("Policy document updated");
}
