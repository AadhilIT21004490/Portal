import "server-only";
import { cache } from "react";
import { z } from "zod";
import { Prisma } from "@/generated/prisma/client";
import { ACL_CONTACT } from "@/config/contact";
import { prisma, type Db } from "@/server/db";
import {
  EMAIL_TEMPLATES,
  type EmailTemplate,
  type EmailTemplateKey,
} from "@/server/email/templates";

/**
 * Settings (FR-8.3, FR-14.1, FR-14.2). Each key has a Zod schema; reads fall back
 * to defaults when a key has never been saved.
 */

export const contactSchema = z.object({
  whatsapp: z.string().trim().min(5).max(30),
  email: z.email().trim(),
  website: z.url().trim(),
  websiteLabel: z.string().trim().min(1).max(80),
  facebook: z.union([z.url().trim(), z.literal("")]),
  linkedin: z.union([z.url().trim(), z.literal("")]),
  instagram: z.union([z.url().trim(), z.literal("")]),
});
export type Contact = z.infer<typeof contactSchema>;

/** Percent as a decimal string, 0 to 100 with up to 2 decimals. Never a float (NFR-5.1). */
export const taxRateSchema = z.object({
  percent: z
    .string()
    .trim()
    .regex(/^\d{1,3}(\.\d{1,2})?$/, "Enter a percentage like 30 or 24.5")
    .refine((v) => Number(v) <= 100, "Must be 100 or less"),
});

export const templateOverrideSchema = z.object({
  subject: z.string().trim().min(1).max(200),
  body: z.string().trim().min(1).max(5000),
});
const templateOverridesSchema = z.record(z.string(), templateOverrideSchema);

export const policyDocumentSchema = z.object({ fileId: z.uuid() });

/** Currencies whose default rate ACL enters by hand; every other one updates itself (FR-14.3). */
export const manualRatesSchema = z.object({ currencies: z.array(z.string().length(3)) });

/** When the rates provider last answered, and why it last failed (FR-14.3). */
export const rateSyncSchema = z.object({
  lastSuccessAt: z.iso.datetime().nullable(),
  lastError: z.string().nullable(),
});
export type RateSync = z.infer<typeof rateSyncSchema>;

const SCHEMAS = {
  contact: contactSchema,
  tax_rate: taxRateSchema,
  email_templates: templateOverridesSchema,
  policy_document: policyDocumentSchema,
  manual_rates: manualRatesSchema,
  rate_sync: rateSyncSchema,
} as const;
type SettingKey = keyof typeof SCHEMAS;
type SettingValue<K extends SettingKey> = z.infer<(typeof SCHEMAS)[K]>;

const readSetting = cache(async <K extends SettingKey>(key: K): Promise<SettingValue<K> | null> => {
  const row = await prisma.setting.findUnique({ where: { key } });
  if (!row || row.archivedAt) return null;
  const parsed = SCHEMAS[key].safeParse(row.value);
  return parsed.success ? (parsed.data as SettingValue<K>) : null;
});

/**
 * NFR-2.2: the footer contacts and policy link are read on every public page.
 * They change rarely, so this process keeps them for a minute; saving a setting
 * here clears the copy at once. Other keys are always read fresh.
 */
const SHARED_TTL_MS = 60_000;
const SHARED_KEYS: ReadonlySet<SettingKey> = new Set(["contact", "policy_document"]);
const shared = new Map<SettingKey, { at: number; value: unknown }>();

async function readShared<K extends SettingKey>(key: K): Promise<SettingValue<K> | null> {
  const hit = shared.get(key);
  if (hit && Date.now() - hit.at < SHARED_TTL_MS) return hit.value as SettingValue<K> | null;
  const value = await readSetting(key);
  shared.set(key, { at: Date.now(), value });
  return value;
}

export async function writeSetting<K extends SettingKey>(db: Db, key: K, value: SettingValue<K>) {
  const data = SCHEMAS[key].parse(value) as Prisma.InputJsonValue;
  await db.setting.upsert({
    where: { key },
    create: { key, value: data },
    update: { value: data },
  });
  if (SHARED_KEYS.has(key)) shared.delete(key);
}

export async function getManualRateCurrencies(): Promise<string[]> {
  return (await readSetting("manual_rates"))?.currencies ?? [];
}

export async function getRateSync(): Promise<RateSync> {
  return (await readSetting("rate_sync")) ?? { lastSuccessAt: null, lastError: null };
}

export async function getContact(): Promise<Contact> {
  return (await readShared("contact")) ?? { ...ACL_CONTACT };
}

/** Tax rate percent string, or null until ACL's accountant confirms it (O-1). */
export async function getTaxRatePercent(): Promise<string | null> {
  return (await readSetting("tax_rate"))?.percent ?? null;
}

export async function getEmailTemplate(
  key: EmailTemplateKey,
): Promise<EmailTemplate & { actionLabel?: string }> {
  const def = EMAIL_TEMPLATES[key];
  const override = (await readSetting("email_templates"))?.[key];
  return {
    subject: override?.subject ?? def.subject,
    body: override?.body ?? def.body,
    actionLabel: def.actionLabel,
  };
}

export async function getTemplateOverrides(): Promise<Record<string, EmailTemplate>> {
  return (await readSetting("email_templates")) ?? {};
}

export async function getPolicyDocumentId(): Promise<string | null> {
  return (await readShared("policy_document"))?.fileId ?? null;
}
