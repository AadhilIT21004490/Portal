/**
 * Email templates (FR-14.1, FR-17.2). ACL can edit the subject and body of each
 * in Settings; these are the defaults. Bodies are plain text: blank lines split
 * paragraphs and {{name}} placeholders are filled in and HTML-escaped.
 */

export interface EmailTemplate {
  subject: string;
  body: string;
}

export interface TemplateDefinition extends EmailTemplate {
  label: string;
  /** Button text; the button links to {{action_url}}. */
  actionLabel?: string;
  vars: string[];
  /** Phase that first sends this email. */
  phase: number;
}

export const EMAIL_TEMPLATES = {
  admin_invite: {
    label: "Admin invitation",
    phase: 1,
    vars: ["name", "inviter", "action_url"],
    actionLabel: "Set your password",
    subject: "You have been added as an ACL Academy admin",
    body: "Hello {{name}},\n\n{{inviter}} has added you as an administrator of the ACL Academy Portal.\n\nSet your password with the button below. The link works for 3 days. After that you will set up two-factor sign-in with an authenticator app.",
  },
  password_reset: {
    label: "Password reset",
    phase: 1,
    vars: ["name", "action_url"],
    actionLabel: "Reset your password",
    subject: "Reset your ACL Academy password",
    body: "Hello {{name}},\n\nWe received a request to reset your ACL Academy Portal password. The link below works for 1 hour.\n\nIf you did not ask for this, you can ignore this email; your password will not change.",
  },
  account_access: {
    label: "Student account access",
    phase: 3,
    vars: ["name", "course", "batch", "email", "action_url"],
    actionLabel: "Set your password",
    subject: "Your ACL Academy portal access",
    body: "Hello {{name}},\n\nWelcome to {{course}} ({{batch}}). Your registration has been approved.\n\nYour username is {{email}}. Set your password with the button below; the link works for 3 days.",
  },
  class_rescheduled: {
    label: "Class rescheduled",
    phase: 5,
    vars: ["name", "class", "course", "batch", "when", "action_url"],
    actionLabel: "View your classes",
    subject: "{{class}} has moved to {{when}}",
    body: "Hello {{name}},\n\n{{class}} for {{course}} {{batch}} has been rescheduled to {{when}} (Sri Lanka time).",
  },
  payment_confirmed: {
    label: "Payment confirmed",
    phase: 4,
    vars: ["name", "amount", "instalment", "action_url"],
    actionLabel: "View your payments",
    subject: "Payment received: {{amount}}",
    body: "Hello {{name}},\n\nWe have confirmed your payment of {{amount}} for {{instalment}}. Thank you.",
  },
  payment_rejected: {
    label: "Payment not accepted",
    phase: 4,
    vars: ["name", "amount", "reason", "action_url"],
    actionLabel: "View your payments",
    subject: "We could not confirm your payment",
    body: "Hello {{name}},\n\nWe could not confirm your payment upload of {{amount}}.\n\nReason: {{reason}}\n\nPlease check the details and upload again, or contact us on WhatsApp.",
  },
  instalment_due: {
    label: "Instalment due in 3 days",
    phase: 4,
    vars: ["name", "instalment", "amount", "due_date", "action_url"],
    actionLabel: "Pay and upload receipt",
    subject: "{{instalment}} is due on {{due_date}}",
    body: "Hello {{name}},\n\nA reminder that {{instalment}} of {{amount}} is due on {{due_date}}.",
  },
  instalment_overdue: {
    label: "Instalment overdue",
    phase: 4,
    vars: ["name", "instalment", "amount", "due_date", "action_url"],
    actionLabel: "Pay and upload receipt",
    subject: "{{instalment}} is overdue",
    body: "Hello {{name}},\n\n{{instalment}} of {{amount}} was due on {{due_date}} and is now overdue. Please pay and upload your receipt.",
  },
  mock_report_sent: {
    label: "Mock interview report sent",
    phase: 7,
    vars: ["name", "mock", "action_url"],
    actionLabel: "Download your report",
    subject: "Your {{mock}} report is ready",
    body: "Hello {{name}},\n\nYour report for {{mock}} is ready in the portal.",
  },
  assessment_marked: {
    label: "Assessment marked",
    phase: 7,
    vars: ["name", "module", "mark", "action_url"],
    actionLabel: "See your feedback",
    subject: "{{module}} has been marked",
    body: "Hello {{name}},\n\nYour submission for {{module}} has been marked: {{mark}}.",
  },
  new_notice: {
    label: "New notice",
    phase: 5,
    vars: ["name", "title", "action_url"],
    actionLabel: "Read the notice",
    subject: "New notice: {{title}}",
    body: "Hello {{name}},\n\nACL Academy posted a new notice: {{title}}.",
  },
} satisfies Record<string, TemplateDefinition>;

export type EmailTemplateKey = keyof typeof EMAIL_TEMPLATES;

export function isTemplateKey(key: string): key is EmailTemplateKey {
  return key in EMAIL_TEMPLATES;
}

export function escapeHtml(text: string): string {
  return text
    .replace(/&/g, "&amp;")
    .replace(/</g, "&lt;")
    .replace(/>/g, "&gt;")
    .replace(/"/g, "&quot;")
    .replace(/'/g, "&#39;");
}

/** Replace {{var}}. Unknown placeholders stay visible so a typo shows up in the preview. */
export function fill(text: string, vars: Record<string, string>, escape = false): string {
  return text.replace(/\{\{\s*([a-z_]+)\s*\}\}/g, (match, name: string) => {
    const value = vars[name];
    if (value === undefined) return escape ? escapeHtml(match) : match;
    return escape ? escapeHtml(value) : value;
  });
}

export interface RenderedEmail {
  subject: string;
  html: string;
  text: string;
}

const C = {
  primary: "#0F3590",
  accent: "#F5925A",
  page: "#F4F1EA",
  ink: "#1C2233",
  muted: "#5D6475",
};

export function renderEmail(
  template: EmailTemplate & { actionLabel?: string },
  vars: Record<string, string>,
  footer: { email: string; whatsapp: string; website: string },
): RenderedEmail {
  const subject = fill(template.subject, vars).replace(/[\r\n]+/g, " ");
  const paragraphs = template.body
    .split(/\n\s*\n/)
    .map((p) => p.trim())
    .filter(Boolean);
  const actionUrl = vars.action_url;
  const button =
    template.actionLabel && actionUrl && /^https?:\/\//.test(actionUrl)
      ? `<p style="margin:28px 0"><a href="${escapeHtml(actionUrl)}" style="background:${C.primary};color:#fff;text-decoration:none;padding:12px 22px;border-radius:8px;font-weight:600;display:inline-block">${escapeHtml(template.actionLabel)}</a></p>`
      : "";
  const bodyHtml = paragraphs
    .map(
      (p) =>
        `<p style="margin:0 0 16px;line-height:1.6">${fill(p, vars, true).replace(/\n/g, "<br>")}</p>`,
    )
    .join("");

  const html = `<!doctype html><html><body style="margin:0;background:${C.page};font-family:Poppins,Arial,sans-serif;color:${C.ink}">
<table role="presentation" width="100%" cellpadding="0" cellspacing="0" style="background:${C.page};padding:24px 12px"><tr><td align="center">
<table role="presentation" width="100%" cellpadding="0" cellspacing="0" style="max-width:560px;background:#fff;border-radius:16px;overflow:hidden">
<tr><td style="background:${C.primary};padding:20px 28px;color:#fff;font-weight:700;font-size:18px">ACL Academy<div style="height:3px;width:40px;background:${C.accent};margin-top:8px;border-radius:2px"></div></td></tr>
<tr><td style="padding:28px;font-size:15px">${bodyHtml}${button}</td></tr>
<tr><td style="padding:18px 28px;background:#FAF8F4;color:${C.muted};font-size:12px;line-height:1.6">ACL Academy · ${escapeHtml(footer.email)} · WhatsApp ${escapeHtml(footer.whatsapp)} · ${escapeHtml(footer.website)}</td></tr>
</table></td></tr></table></body></html>`;

  const text = [
    ...paragraphs.map((p) => fill(p, vars)),
    template.actionLabel && actionUrl ? `${template.actionLabel}: ${actionUrl}` : "",
    `--\nACL Academy · ${footer.email} · WhatsApp ${footer.whatsapp} · ${footer.website}`,
  ]
    .filter(Boolean)
    .join("\n\n");

  return { subject, html, text };
}
