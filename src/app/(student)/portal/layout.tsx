import type { Metadata } from "next";
import { SignedInBar } from "@/components/layout/signed-in-bar";
import { SiteFooter } from "@/components/layout/site-footer";
import { StudentNav } from "@/components/layout/student-nav";
import { portalTabs, STUDENT_LINKS } from "@/components/portal/links";
import { requireStudent } from "@/server/auth/guards";
import { portalSections } from "@/server/services/portal";

export const metadata: Metadata = { title: { default: "My portal", template: "%s · ACL Academy" } };

// Every student query also filters to the signed-in student's own records (FR-1.3).
export default async function StudentLayout({ children }: { children: React.ReactNode }) {
  const { user } = await requireStudent();
  const items = portalTabs(await portalSections(user.id)).map((t) => {
    const href = STUDENT_LINKS.tab(t.value);
    return { value: href, label: t.label, href };
  });
  return (
    <div className="flex min-h-dvh flex-col">
      <SignedInBar user={user} />
      <div className="border-b border-line bg-white">
        <div className="mx-auto max-w-5xl px-4">
          <StudentNav items={items} />
        </div>
      </div>
      <main id="main" className="mx-auto w-full max-w-5xl flex-1 px-4 py-6">
        {children}
      </main>
      <SiteFooter />
    </div>
  );
}
