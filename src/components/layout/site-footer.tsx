import { Globe, Mail } from "lucide-react";
import { ACL_CONTACT } from "@/config/contact";
import { WhatsAppLink } from "@/components/kit/whatsapp-link";

/** ACL contacts in every footer (FR-14.2, FR-15.11). */
export function SiteFooter() {
  const socials = [
    { label: "Facebook", url: ACL_CONTACT.facebook },
    { label: "LinkedIn", url: ACL_CONTACT.linkedin },
    { label: "Instagram", url: ACL_CONTACT.instagram },
  ];
  return (
    <footer className="mt-12 border-t border-line bg-white/70">
      <div className="mx-auto flex max-w-7xl flex-col gap-4 px-4 py-6 text-sm text-muted tab:flex-row tab:items-center tab:justify-between">
        <p>© {new Date().getFullYear()} ACL Academy</p>
        <ul className="flex flex-wrap items-center gap-x-5 gap-y-2">
          <li>
            <WhatsAppLink phone={ACL_CONTACT.whatsapp} />
          </li>
          <li>
            <a
              href={`mailto:${ACL_CONTACT.email}`}
              className="flex items-center gap-1.5 hover:text-primary"
            >
              <Mail className="size-4" aria-hidden /> {ACL_CONTACT.email}
            </a>
          </li>
          <li>
            <a
              href={ACL_CONTACT.website}
              target="_blank"
              rel="noopener noreferrer"
              className="flex items-center gap-1.5 hover:text-primary"
            >
              <Globe className="size-4" aria-hidden /> {ACL_CONTACT.websiteLabel}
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
