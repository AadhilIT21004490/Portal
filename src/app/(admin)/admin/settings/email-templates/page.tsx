import Link from "next/link";
import { StatusTag } from "@/components/kit";
import { Card } from "@/components/ui/card";
import { cn } from "@/lib/cn";
import { requireAdmin } from "@/server/auth/guards";
import { EMAIL_TEMPLATES, isTemplateKey, type EmailTemplateKey } from "@/server/email/templates";
import { getContact, getEmailTemplate, getTemplateOverrides } from "@/server/services/settings";
import { TemplateEditor } from "./template-editor";

export const metadata = { title: "Email templates" };

/** Editable email wording (FR-14.1) for every email in FR-17.2. */
export default async function EmailTemplatesPage({
  searchParams,
}: {
  searchParams: Promise<{ t?: string }>;
}) {
  await requireAdmin();
  const { t } = await searchParams;
  const key: EmailTemplateKey = t && isTemplateKey(t) ? t : "admin_invite";
  const [overrides, current, contact] = await Promise.all([
    getTemplateOverrides(),
    getEmailTemplate(key),
    getContact(),
  ]);
  const def = EMAIL_TEMPLATES[key];

  return (
    <div className="grid gap-5 nav:grid-cols-[16rem_1fr]">
      <nav aria-label="Templates">
        <ul className="grid gap-1">
          {(Object.keys(EMAIL_TEMPLATES) as EmailTemplateKey[]).map((k) => (
            <li key={k}>
              <Link
                href={`/admin/settings/email-templates?t=${k}`}
                aria-current={k === key ? "page" : undefined}
                className={cn(
                  "flex items-center justify-between gap-2 rounded-lg px-3 py-2 text-sm",
                  k === key ? "bg-primary text-white" : "hover:bg-white",
                )}
              >
                {EMAIL_TEMPLATES[k].label}
                {overrides[k] && (
                  <span
                    className={cn("text-xs", k === key ? "text-primary-100" : "text-accent-700")}
                  >
                    Edited
                  </span>
                )}
              </Link>
            </li>
          ))}
        </ul>
      </nav>
      <Card>
        <div className="mb-4 flex flex-wrap items-center gap-2">
          <h2 className="text-lg font-semibold">{def.label}</h2>
          {def.phase > 1 && <StatusTag tone="neutral">{`Sent from Phase ${def.phase}`}</StatusTag>}
        </div>
        <TemplateEditor
          key={key}
          templateKey={key}
          subject={current.subject}
          body={current.body}
          actionLabel={def.actionLabel}
          vars={def.vars}
          customised={!!overrides[key]}
          footer={{
            email: contact.email,
            whatsapp: contact.whatsapp,
            website: contact.websiteLabel,
          }}
        />
      </Card>
    </div>
  );
}
