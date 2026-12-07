"use client";

import Link from "next/link";
import { usePathname } from "next/navigation";
import type { LucideIcon } from "lucide-react";
import { cn } from "@/lib/cn";

export interface NavItem {
  href: string;
  label: string;
  icon: LucideIcon;
  /** Match only the exact path (for index routes like /admin). */
  exact?: boolean;
}

function isActive(pathname: string, item: NavItem) {
  return item.exact
    ? pathname === item.href
    : pathname === item.href || pathname.startsWith(`${item.href}/`);
}

/**
 * Sidebar at 900 px and wider; scrolling chips below 900 px (NFR-4.1).
 */
export function SideNav({ items, label }: { items: NavItem[]; label: string }) {
  const pathname = usePathname();
  return (
    <nav aria-label={label} className="nav:sticky nav:top-20 nav:w-56 nav:shrink-0 nav:self-start">
      <ul className="-mx-4 no-scrollbar flex gap-2 overflow-x-auto px-4 pb-1 nav:mx-0 nav:flex-col nav:gap-0.5 nav:overflow-visible nav:px-0">
        {items.map((item) => {
          const active = isActive(pathname, item);
          const Icon = item.icon;
          return (
            <li key={item.href} className="shrink-0">
              <Link
                href={item.href}
                aria-current={active ? "page" : undefined}
                className={cn(
                  "flex items-center gap-2.5 text-sm font-medium whitespace-nowrap transition-colors",
                  "h-9 rounded-full border px-3.5 nav:h-10 nav:rounded-xl nav:border-0",
                  active
                    ? "border-primary bg-primary text-white"
                    : "border-line bg-white text-muted hover:text-ink nav:bg-transparent nav:hover:bg-white",
                )}
              >
                <Icon
                  className={cn("size-4 shrink-0", !active && "text-primary-400")}
                  aria-hidden
                />
                {item.label}
              </Link>
            </li>
          );
        })}
      </ul>
    </nav>
  );
}
