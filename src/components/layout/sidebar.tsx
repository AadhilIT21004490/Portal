"use client";

import * as React from "react";
import Image from "next/image";
import Link from "next/link";
import { ChevronLeft } from "lucide-react";
import mark from "@/app/icon.png";
import { cn } from "@/lib/cn";
import { Logo } from "./logo";
import type { NavGroup } from "./nav-config";
import { SideNav } from "./side-nav";
import { SIDEBAR_COLLAPSED, SIDEBAR_COOKIE } from "./sidebar-state";

/**
 * Fixed sidebar at 900 px and wider (NFR-4.1). The button on its edge shrinks
 * it to icons only; the choice is kept in a cookie so pages render at the right width.
 */
export function Sidebar({
  groups,
  label,
  home,
  defaultCollapsed,
}: {
  groups: NavGroup[];
  label: string;
  home: string;
  defaultCollapsed: boolean;
}) {
  // Moving between admin, portal and account remounts this with a possibly cached
  // server value, so the browser's own cookie wins.
  const [collapsed, setCollapsed] = React.useState(() =>
    typeof document === "undefined"
      ? defaultCollapsed
      : document.cookie.split("; ").includes(`${SIDEBAR_COOKIE}=${SIDEBAR_COLLAPSED}`),
  );

  function toggle() {
    const next = !collapsed;
    setCollapsed(next);
    document.cookie = `${SIDEBAR_COOKIE}=${next ? SIDEBAR_COLLAPSED : "expanded"}; path=/; max-age=31536000; samesite=lax`;
  }

  const action = collapsed ? "Expand sidebar" : "Collapse sidebar";
  return (
    // Above the sticky header (z-40), which the edge button overlaps; below dialogs (z-50).
    <aside
      className={cn(
        "sticky top-0 z-[45] hidden h-dvh shrink-0 flex-col border-r border-line bg-white transition-[width] duration-200 motion-reduce:transition-none nav:flex",
        collapsed ? "w-[4.5rem]" : "w-64",
      )}
    >
      <div
        className={cn(
          "flex h-16 shrink-0 items-center overflow-hidden border-b border-line",
          collapsed ? "justify-center" : "px-5",
        )}
      >
        {collapsed ? (
          <Link href={home} title="ACL Academy home">
            <Image src={mark} alt="ACL Academy home" width={36} height={36} />
          </Link>
        ) : (
          <Logo href={home} />
        )}
      </div>
      <button
        type="button"
        onClick={toggle}
        aria-label={action}
        title={action}
        className="absolute top-16 -right-3.5 flex size-7 -translate-y-1/2 items-center justify-center rounded-full border border-line bg-white text-primary shadow-sm transition-colors hover:bg-primary hover:text-white"
      >
        <ChevronLeft
          className={cn(
            "size-4 transition-transform motion-reduce:transition-none",
            collapsed && "rotate-180",
          )}
          aria-hidden
        />
      </button>
      <div
        className={cn(
          "flex-1 overflow-x-hidden overflow-y-auto px-3 py-5",
          collapsed && "no-scrollbar",
        )}
      >
        <SideNav groups={groups} label={label} collapsed={collapsed} />
      </div>
    </aside>
  );
}
