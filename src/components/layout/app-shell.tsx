import * as React from "react";
import type { CurrentUser } from "@/server/auth/guards";
import { portalTabs } from "@/components/portal/links";
import { portalSections } from "@/server/services/portal";
import { unreadCount } from "@/server/services/notifications";
import { Logo } from "./logo";
import { MobileNav } from "./mobile-nav";
import { ADMIN_NAV, studentNav, type NavGroup } from "./nav-config";
import { NotificationBell } from "./notification-bell";
import { SideNav } from "./side-nav";
import { SiteFooter } from "./site-footer";
import { UserMenu } from "./user-menu";

/**
 * Signed-in page frame for admins and students (NFR-4.1): a full-height sidebar
 * at 900 px and wider (a drawer below), a slim header with the bell and account
 * menu, and the page at full width.
 */
export async function AppShell({
  user,
  children,
}: {
  user: CurrentUser;
  children: React.ReactNode;
}) {
  const isAdmin = user.role === "admin";
  const home = isAdmin ? "/admin" : "/portal";
  const label = isAdmin ? "Admin" : "Student portal";
  const [groups, unread]: [NavGroup[], number] = await Promise.all([
    isAdmin
      ? Promise.resolve(ADMIN_NAV)
      : portalSections(user.id).then((s) => studentNav(portalTabs(s))),
    unreadCount(user.id),
  ]);

  return (
    <div className="flex min-h-dvh">
      <aside className="sticky top-0 hidden h-dvh w-64 shrink-0 flex-col border-r border-line bg-white nav:flex">
        <div className="flex h-16 shrink-0 items-center border-b border-line px-5">
          <Logo href={home} />
        </div>
        <div className="flex-1 overflow-y-auto px-3 py-5">
          <SideNav groups={groups} label={label} />
        </div>
      </aside>

      <div className="flex min-w-0 flex-1 flex-col">
        <header className="sticky top-0 z-40 border-b border-line bg-white/90 backdrop-blur">
          <div className="flex h-16 items-center gap-2 px-3 tab:px-5 nav:px-8">
            <MobileNav groups={groups} label={label} home={home} />
            <Logo href={home} size="sm" className="nav:hidden" />
            <p className="hidden text-sm font-medium text-muted nav:block">
              {isAdmin ? "Admin portal" : "Student portal"}
            </p>
            <div className="ml-auto flex items-center gap-1">
              <NotificationBell href={`${home}/notifications`} unread={unread} />
              <UserMenu name={user.name} role={user.role} />
            </div>
          </div>
        </header>
        <main
          id="main"
          className="mx-auto w-full max-w-[100rem] flex-1 px-4 py-6 tab:px-6 nav:px-8 nav:py-8"
        >
          {children}
        </main>
        <SiteFooter variant="compact" />
      </div>
    </div>
  );
}
