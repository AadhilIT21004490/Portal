import * as React from "react";
import { cookies } from "next/headers";
import type { CurrentUser } from "@/server/auth/guards";
import { portalTabs } from "@/components/portal/links";
import { portalSections } from "@/server/services/portal";
import { unreadCount } from "@/server/services/notifications";
import { Logo } from "./logo";
import { MobileNav } from "./mobile-nav";
import { ADMIN_NAV, studentNav, type NavGroup } from "./nav-config";
import { NotificationBell } from "./notification-bell";
import { SettingsMenu } from "./settings-menu";
import { Sidebar } from "./sidebar";
import { SIDEBAR_COLLAPSED, SIDEBAR_COOKIE } from "./sidebar-state";
import { SiteFooter } from "./site-footer";
import { UserMenu } from "./user-menu";

/**
 * Signed-in page frame for admins and students (NFR-4.1): a full-height sidebar
 * at 900 px and wider that shrinks to icons (a drawer below), a slim header with the bell and account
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
  const [groups, unread, cookieStore]: [NavGroup[], number, Awaited<ReturnType<typeof cookies>>] =
    await Promise.all([
      isAdmin
        ? Promise.resolve(ADMIN_NAV)
        : portalSections(user.id).then((s) => studentNav(portalTabs(s))),
      unreadCount(user.id),
      cookies(),
    ]);

  return (
    <div className="flex min-h-dvh">
      <Sidebar
        groups={groups}
        label={label}
        home={home}
        defaultCollapsed={cookieStore.get(SIDEBAR_COOKIE)?.value === SIDEBAR_COLLAPSED}
      />

      <div className="flex min-w-0 flex-1 flex-col">
        <header className="sticky top-0 z-40 border-b border-line bg-white/90 backdrop-blur">
          <div className="flex h-16 items-center gap-2 px-3 tab:px-5 nav:px-8">
            <MobileNav groups={groups} label={label} home={home} />
            <Logo href={home} size="sm" className="nav:hidden" />
            <p className="hidden font-display text-xl font-extrabold tracking-tight text-primary nav:block">
              {isAdmin ? "Admin" : "Student"}{" "}
              <span className="font-medium text-primary-400">Portal</span>
            </p>
            <div className="ml-auto flex items-center gap-1">
              <NotificationBell href={`${home}/notifications`} unread={unread} />
              <UserMenu name={user.name} role={user.role} />
              {isAdmin && <SettingsMenu />}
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
