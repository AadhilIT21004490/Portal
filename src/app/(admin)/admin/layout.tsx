import type { Metadata } from "next";
import { NotificationBell } from "@/components/layout/notification-bell";
import { SiteFooter } from "@/components/layout/site-footer";
import { TopBar, UserChip } from "@/components/layout/top-bar";
import { AdminNav } from "./admin-nav";

export const metadata: Metadata = { title: { default: "Admin", template: "%s · ACL Admin" } };

// Phase 1 adds requireAdmin() here and in every Server Action (FR-1.3, NFR-1.3).
export default function AdminLayout({ children }: { children: React.ReactNode }) {
  return (
    <div className="flex min-h-dvh flex-col">
      <TopBar home="/admin">
        <NotificationBell href="/admin/notifications" />
        <UserChip name="ACL Admin" role="Admin" />
      </TopBar>
      <div className="mx-auto flex w-full max-w-7xl flex-1 flex-col gap-5 px-4 py-5 nav:flex-row nav:gap-8 nav:py-8">
        <AdminNav />
        <main id="main" className="min-w-0 flex-1">
          {children}
        </main>
      </div>
      <SiteFooter />
    </div>
  );
}
