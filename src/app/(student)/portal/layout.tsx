import type { Metadata } from "next";
import { NotificationBell } from "@/components/layout/notification-bell";
import { SiteFooter } from "@/components/layout/site-footer";
import { StudentNav } from "@/components/layout/student-nav";
import { TopBar, UserChip } from "@/components/layout/top-bar";

export const metadata: Metadata = { title: { default: "My portal", template: "%s · ACL Academy" } };

// Phase 1 adds the signed-in student check; every query filters to their own records (FR-1.3).
export default function StudentLayout({ children }: { children: React.ReactNode }) {
  return (
    <div className="flex min-h-dvh flex-col">
      <TopBar home="/portal">
        <NotificationBell href="/portal/notifications" />
        <UserChip name="Student Name" role="Student" />
      </TopBar>
      <div className="border-b border-line bg-white">
        <div className="mx-auto max-w-5xl px-4">
          <StudentNav />
        </div>
      </div>
      <main id="main" className="mx-auto w-full max-w-5xl flex-1 px-4 py-6">
        {children}
      </main>
      <SiteFooter />
    </div>
  );
}
