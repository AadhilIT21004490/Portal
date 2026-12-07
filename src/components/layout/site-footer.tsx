import { Globe, Mail } from "lucide-react";
import { WhatsAppLink } from "@/components/kit/whatsapp-link";
import { getContact } from "@/server/services/settings";

/** ACL contacts in every footer (FR-14.2, FR-15.11), edited in Settings (FR-14.1). */
export async function SiteFooter() {
  const contact = await getContact();
  const socials = [
    { label: "Facebook", url: contact.facebook },
    { label: "LinkedIn", url: contact.linkedin },
    { label: "Instagram", url: contact.instagram },
  ];
  return (
    <footer className="mt-12 border-t border-line bg-white/70">
      <div className="mx-auto flex max-w-7xl flex-col gap-4 px-4 py-6 text-sm text-muted tab:flex-row tab:items-center tab:justify-between">
        <p>© {new Date().getFullYear()} ACL Academy</p>
        <ul className="flex flex-wrap items-center gap-x-5 gap-y-2">
          <li>
            <WhatsAppLink phone={contact.whatsapp} />
          </li>
          <li>
            <a
              href={`mailto:${contact.email}`}
              className="flex items-center gap-1.5 hover:text-primary"
            >
              <Mail className="size-4" aria-hidden /> {contact.email}
            </a>
          </li>
          <li>
            <a
              href={contact.website}
              target="_blank"
              rel="noopener noreferrer"
              className="flex items-center gap-1.5 hover:text-primary"
            >
              <Globe className="size-4" aria-hidden /> {contact.websiteLabel}
            </a>
          </li>
          {socials.map((s) => (
            <li key={s.label}>
              {s.url ? (
                <a
                  href={s.url}
                  target="_blank"
                  rel="noopener noreferrer"
                  className="hover:text-primary"
                >
                  {s.label}
                </a>
              ) : (
                <span>{s.label}</span>
              )}
            </li>
          ))}
        </ul>
      </div>
    </footer>
  );
}
