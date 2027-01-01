"use client";

import Link from "next/link";
import { usePathname } from "next/navigation";
import * as Menu from "@radix-ui/react-dropdown-menu";
import { ArrowLeftRight, FileText, Mail, Settings, SlidersHorizontal } from "lucide-react";
import { cn } from "@/lib/cn";

const ITEMS = [
  { href: "/admin/settings", label: "General settings", icon: SlidersHorizontal },
  { href: "/admin/settings/exchange-rates", label: "Exchange settings", icon: ArrowLeftRight },
  { href: "/admin/settings/email-templates", label: "Email templates", icon: Mail },
  { href: "/admin/settings/documents", label: "Documents settings", icon: FileText },
];

/**
 * Header shortcut to each settings page, admins only (FR-14.1). Hidden below
 * 600 px, where the header has no room; the drawer's Settings entry covers it.
 */
export function SettingsMenu() {
  const pathname = usePathname();
  return (
    <Menu.Root>
      <Menu.Trigger
        aria-label="Settings menu"
        title="Settings"
        className="hidden size-10 items-center justify-center rounded-full text-primary hover:bg-primary-50 data-[state=open]:bg-primary-50 tab:flex"
      >
        <Settings className="size-5" aria-hidden />
      </Menu.Trigger>
      <Menu.Portal>
        <Menu.Content
          align="end"
          sideOffset={6}
          className="z-50 min-w-56 rounded-xl border border-line bg-white p-1 text-sm shadow-lg"
        >
          {ITEMS.map(({ href, label, icon: Icon }) => {
            const active = pathname === href;
            return (
              <Menu.Item key={href} asChild>
                <Link
                  href={href}
                  aria-current={active ? "page" : undefined}
                  className={cn(
                    "flex items-center gap-2 rounded-lg px-3 py-2 outline-none data-highlighted:bg-primary-50",
                    active && "font-semibold text-primary",
                  )}
                >
                  <Icon className="size-4 text-primary-400" aria-hidden /> {label}
                </Link>
              </Menu.Item>
            );
          })}
        </Menu.Content>
      </Menu.Portal>
    </Menu.Root>
  );
}
