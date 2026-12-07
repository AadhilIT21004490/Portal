import "server-only";
import { Resend } from "resend";
import { env } from "@/server/env";
import { getContact, getEmailTemplate } from "@/server/services/settings";
import { renderEmail, type EmailTemplateKey, type RenderedEmail } from "./templates";

/**
 * Transactional email through Resend (NFR-6.4). Without RESEND_API_KEY outside
 * production, emails are printed to the server console so links can be followed
 * in development.
 */
export async function sendEmail(to: string, email: RenderedEmail): Promise<void> {
  const { RESEND_API_KEY, EMAIL_FROM } = env();
  if (!RESEND_API_KEY) {
    if (process.env.NODE_ENV === "production") throw new Error("RESEND_API_KEY is not set");
    console.info(`\n[email] to=${to}\nsubject: ${email.subject}\n${email.text}\n`);
    return;
  }
  const { error } = await new Resend(RESEND_API_KEY).emails.send({
    from: EMAIL_FROM,
    to,
    subject: email.subject,
    html: email.html,
    text: email.text,
  });
  if (error) throw new Error(`Email to ${to} failed: ${error.message}`);
}

export async function sendTemplate(
  key: EmailTemplateKey,
  to: string,
  vars: Record<string, string>,
): Promise<void> {
  const [template, contact] = await Promise.all([getEmailTemplate(key), getContact()]);
  await sendEmail(
    to,
    renderEmail(template, vars, {
      email: contact.email,
      whatsapp: contact.whatsapp,
      website: contact.websiteLabel,
    }),
  );
}
