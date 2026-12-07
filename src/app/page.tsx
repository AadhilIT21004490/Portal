import Link from "next/link";
import { ArrowRight, GraduationCap, LayoutDashboard, Palette, UserPlus } from "lucide-react";
import { Logo } from "@/components/layout/logo";
import { SiteFooter } from "@/components/layout/site-footer";

// Phase 0 only: from Phase 1, "/" sends signed-out users to /login and others to their portal.
const LINKS = [
  { href: "/admin", label: "Admin portal", note: "Dashboard shell", icon: LayoutDashboard },
  { href: "/portal", label: "Student portal", note: "Student shell", icon: GraduationCap },
  { href: "/register", label: "Registration", note: "Public form shell", icon: UserPlus },
  { href: "/admin/ui-kit", label: "UI kit", note: "Every Phase 0 component", icon: Palette },
];

export default function Home() {
  return (
    <div className="flex min-h-dvh flex-col">
      <main className="mx-auto flex w-full max-w-3xl flex-1 flex-col justify-center gap-8 px-4 py-12">
        <Logo />
        <div>
          <h1 className="text-3xl font-semibold text-primary">ACL Academy Portal</h1>
          <p className="mt-2 text-muted">Phase 0 preview. Sign-in arrives in Phase 1.</p>
        </div>
        <ul className="grid gap-3 tab:grid-cols-2">
          {LINKS.map(({ href, label, note, icon: Icon }) => (
            <li key={href}>
              <Link
                href={href}
                className="group flex items-center gap-4 rounded-2xl border border-line bg-white p-5 transition-shadow hover:shadow-md"
              >
                <span className="flex size-11 items-center justify-center rounded-xl bg-primary-50 text-primary">
                  <Icon className="size-5" aria-hidden />
                </span>
                <span className="flex-1">
                  <span className="block font-semibold">{label}</span>
                  <span className="block text-sm text-muted">{note}</span>
                </span>
                <ArrowRight
                  className="size-5 text-primary-300 transition-transform group-hover:translate-x-1"
                  aria-hidden
                />
              </Link>
            </li>
          ))}
        </ul>
      </main>
      <SiteFooter />
    </div>
  );
}
