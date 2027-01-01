import Image from "next/image";
import { Globe, Mail, MessageCircle } from "lucide-react";
import { cn } from "@/lib/cn";
import { whatsappLink } from "@/lib/whatsapp";
import { getContact } from "@/server/services/settings";

/** The theme's navy focus ring disappears on this background. */
const FOCUS = "focus-visible:outline-accent";

/** Brand glyphs on a 24 px grid: lucide no longer ships them. */
const SOCIAL_ICONS = {
  Facebook:
    "M14 8.5V7c0-.7.4-1 1.1-1H17V2.5h-2.8C11.4 2.5 10 4.2 10 6.7v1.8H7.5V12H10v9.5h4V12h2.7l.5-3.5H14Z",
  LinkedIn:
    "M4 9h3.8v11.5H4V9Zm1.9-5.7a2.2 2.2 0 1 1 0 4.4 2.2 2.2 0 0 1 0-4.4ZM10.2 9h3.6v1.6c.6-1 1.9-1.9 3.7-1.9 3.4 0 4.3 2.1 4.3 5.2v6.6H18v-6c0-1.5-.3-2.6-1.9-2.6s-2.1 1.2-2.1 2.6v6h-3.8V9Z",
  Instagram:
    "M8 2.5h8A5.5 5.5 0 0 1 21.5 8v8a5.5 5.5 0 0 1-5.5 5.5H8A5.5 5.5 0 0 1 2.5 16V8A5.5 5.5 0 0 1 8 2.5Zm0 2A3.5 3.5 0 0 0 4.5 8v8A3.5 3.5 0 0 0 8 19.5h8a3.5 3.5 0 0 0 3.5-3.5V8A3.5 3.5 0 0 0 16 4.5H8Zm4 2.8a4.7 4.7 0 1 1 0 9.4 4.7 4.7 0 0 1 0-9.4Zm0 2a2.7 2.7 0 1 0 0 5.4 2.7 2.7 0 0 0 0-5.4Zm4.9-3.4a1.1 1.1 0 1 1 0 2.2 1.1 1.1 0 0 1 0-2.2Z",
} as const;

/**
 * ACL contacts in every footer (FR-14.2, FR-15.11), edited in Settings (FR-14.1).
 * `full` closes the public and sign-in pages; `compact` is the slim bar under
 * signed-in pages, lined up with the AppShell content.
 */
export async function SiteFooter({ variant = "full" }: { variant?: "full" | "compact" }) {
  const contact = await getContact();
  const compact = variant === "compact";
  const contacts = [
    {
      label: "WhatsApp",
      text: contact.whatsapp,
      href: whatsappLink(contact.whatsapp),
      icon: MessageCircle,
    },
    { label: "Email", text: contact.email, href: `mailto:${contact.email}`, icon: Mail },
    { label: "Website", text: contact.websiteLabel, href: contact.website, icon: Globe },
  ];
  const socials = [
    { label: "Facebook", url: contact.facebook },
    { label: "LinkedIn", url: contact.linkedin },
    { label: "Instagram", url: contact.instagram },
  ] as const;

  const logo = (
    <Image
      src="/brand/acl-logo-white.png"
      alt="ACL Academy"
      width={1057}
      height={190}
      className={cn("w-auto self-start", compact ? "h-6" : "h-9")}
    />
  );
  const copyright = <p>© {new Date().getFullYear()} ACL Academy</p>;
  const socialList = (
    <ul className="flex flex-wrap items-center gap-x-5 gap-y-2">
      {socials.map((s) => {
        const content = (
          <>
            <svg viewBox="0 0 24 24" fill="currentColor" className="size-4 shrink-0" aria-hidden>
              <path d={SOCIAL_ICONS[s.label]} />
            </svg>
            {s.label}
          </>
        );
        return (
          <li key={s.label}>
            {s.url ? (
              <a
                href={s.url}
                target="_blank"
                rel="noopener noreferrer"
                className={cn(
                  "flex items-center gap-2 py-1 transition-colors hover:text-white",
                  FOCUS,
                )}
              >
                {content}
              </a>
            ) : (
              <span className="flex items-center gap-2 py-1">{content}</span>
            )}
          </li>
        );
      })}
    </ul>
  );

  if (compact) {
    return (
      <footer className="mt-12 bg-primary-950 text-sm text-white/70">
        <div className="mx-auto w-full max-w-[100rem] px-4 tab:px-6 nav:px-8">
          <div className="flex flex-wrap items-center justify-between gap-x-10 gap-y-4 py-5">
            {logo}
            <ul className="flex flex-wrap items-center gap-x-6 gap-y-2">
              {contacts.map(({ label, text, href, icon: Icon }) => (
                <li key={label}>
                  <a
                    href={href}
                    {...(label !== "Email" && { target: "_blank", rel: "noopener noreferrer" })}
                    className={cn(
                      "flex items-center gap-2 py-1 transition-colors hover:text-white",
                      FOCUS,
                    )}
                  >
                    <Icon className="size-4 shrink-0 text-accent" aria-hidden />
                    <span className="sr-only">{label}: </span>
                    {text}
                  </a>
                </li>
              ))}
            </ul>
          </div>
          <div className="flex flex-wrap items-center justify-between gap-x-10 gap-y-2 border-t border-white/10 py-3 text-xs">
            {copyright}
            {socialList}
          </div>
        </div>
      </footer>
    );
  }

  return (
    <footer className="mt-12 bg-primary-950 text-sm text-white/70">
      <div className="mx-auto w-full max-w-5xl px-4 tab:px-6">
        <div className="grid gap-8 py-10 nav:grid-cols-[1fr_2fr] nav:items-center nav:gap-12">
          <div className="flex flex-col gap-4">
            {logo}
            <p className="max-w-xs leading-relaxed">
              Need help with your registration or account? Message or email us.
            </p>
          </div>
          <ul className="grid gap-x-8 gap-y-2 tab:grid-cols-3">
            {contacts.map(({ label, text, href, icon: Icon }) => (
              <li key={label}>
                <a
                  href={href}
                  {...(label !== "Email" && { target: "_blank", rel: "noopener noreferrer" })}
                  className={cn(
                    "group flex items-center gap-3 py-2 tab:flex-col tab:items-start",
                    FOCUS,
                  )}
                >
                  <Icon className="size-5 shrink-0 text-accent" aria-hidden />
                  <span className="min-w-0">
                    <span className="block text-xs">{label}</span>
                    <span className="block font-medium break-words text-white underline-offset-4 group-hover:underline">
                      {text}
                    </span>
                  </span>
                </a>
              </li>
            ))}
          </ul>
        </div>
        <div className="flex flex-wrap items-center justify-between gap-x-10 gap-y-3 border-t border-white/10 py-5 text-xs">
          {copyright}
          {socialList}
        </div>
      </div>
    </footer>
  );
}
