"use client";

import Link from "next/link";
import { usePathname } from "next/navigation";
import {
  Banknote,
  CalendarDays,
  ChartColumn,
  ClipboardCheck,
  ClipboardList,
  FileClock,
  House,
  LayoutDashboard,
  Megaphone,
  Mic,
  Palette,
  Receipt,
  RotateCcw,
  Settings,
  ShieldCheck,
  TrendingUp,
  UserCog,
  UserRound,
  Users,
  Wallet,
  Bell,
  type LucideIcon,
} from "lucide-react";
import { cn } from "@/lib/cn";
import type { NavGroup, NavIconKey, NavItem } from "./nav-config";

const ICONS: Record<NavIconKey, LucideIcon> = {
  dashboard: LayoutDashboard,
  insights: ChartColumn,
  registrations: ClipboardList,
  students: Users,
  payments: Banknote,
  refunds: RotateCcw,
  finance: TrendingUp,
  expenses: Receipt,
  notices: Megaphone,
  users: ShieldCheck,
  settings: Settings,
  audit: FileClock,
  uikit: Palette,
  home: House,
  classes: CalendarDays,
  mocks: Mic,
  assessments: ClipboardCheck,
  wallet: Wallet,
  profile: UserRound,
  account: UserCog,
  notifications: Bell,
};

function isActive(pathname: string, item: NavItem) {
  return item.exact
    ? pathname === item.href
    : pathname === item.href || pathname.startsWith(`${item.href}/`);
}

/**
 * Vertical sidebar menu (NFR-4.1): in the fixed sidebar at 900 px and wider,
 * and in the slide-in drawer below that. Collapsed, it shows icons only: the
 * names stay for screen readers and appear as tooltips.
 */
export function SideNav({
  groups,
  label,
  onNavigate,
  collapsed = false,
}: {
  groups: NavGroup[];
  label: string;
  onNavigate?: () => void;
  collapsed?: boolean;
}) {
  const pathname = usePathname();
  return (
    <nav aria-label={label} className={cn("grid", collapsed ? "gap-3" : "gap-5")}>
      {groups.map((g, i) => (
        <div key={g.label} className={cn(collapsed && i > 0 && "border-t border-line pt-3")}>
          {groups.length > 1 && (
            <p
              className={cn(
                collapsed
                  ? "sr-only"
                  : "mb-1.5 px-3 text-[11px] font-semibold tracking-wider whitespace-nowrap text-muted uppercase",
              )}
            >
              {g.label}
            </p>
          )}
          <ul className="grid gap-0.5">
            {g.items.map((item) => {
              const active = isActive(pathname, item);
              const Icon = ICONS[item.icon];
              return (
                <li key={item.href}>
                  <Link
                    href={item.href}
                    onClick={onNavigate}
                    title={collapsed ? item.label : undefined}
                    aria-current={active ? "page" : undefined}
                    className={cn(
                      "flex h-10 items-center gap-3 rounded-xl px-3 text-sm font-medium whitespace-nowrap transition-colors",
                      collapsed && "justify-center",
                      active
                        ? "bg-primary text-white shadow-sm shadow-primary/20"
                        : "text-ink/75 hover:bg-primary-50 hover:text-primary",
                    )}
                  >
                    <Icon
                      className={cn("size-[18px] shrink-0", !active && "text-primary-400")}
                      aria-hidden
                    />
                    <span className={cn(collapsed && "sr-only")}>{item.label}</span>
                  </Link>
                </li>
              );
            })}
          </ul>
        </div>
      ))}
    </nav>
  );
}
