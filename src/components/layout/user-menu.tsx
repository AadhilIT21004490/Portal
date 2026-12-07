"use client";

import { useTransition } from "react";
import Link from "next/link";
import * as Menu from "@radix-ui/react-dropdown-menu";
import { ChevronDown, LogOut, UserCog } from "lucide-react";
import { signOutAction } from "@/app/actions/session";

export function UserMenu({ name, role }: { name: string; role: "admin" | "student" }) {
  const initials = name
    .split(/\s+/)
    .map((p) => p[0])
    .join("")
    .slice(0, 2)
    .toUpperCase();
  const [signingOut, startSignOut] = useTransition();
  return (
    <Menu.Root>
      <Menu.Trigger className="flex items-center gap-2 rounded-full py-1 pr-2 pl-1 hover:bg-primary-50 tab:pl-3">
        <span className="hidden text-right leading-tight tab:block">
          <span className="block text-sm font-medium">{name}</span>
          <span className="block text-xs text-muted capitalize">{role}</span>
        </span>
        <span className="flex size-9 items-center justify-center rounded-full bg-accent-100 text-sm font-semibold text-accent-800">
          {initials}
        </span>
        <ChevronDown className="size-4 text-muted" aria-hidden />
        <span className="sr-only">Account menu</span>
      </Menu.Trigger>
      <Menu.Portal>
        <Menu.Content
          align="end"
          sideOffset={6}
          className="z-50 min-w-48 rounded-xl border border-line bg-white p-1 text-sm shadow-lg"
        >
          <Menu.Item asChild>
            <Link
              href="/account"
              className="flex items-center gap-2 rounded-lg px-3 py-2 outline-none data-highlighted:bg-primary-50"
            >
              <UserCog className="size-4 text-primary-400" aria-hidden /> Account and security
            </Link>
          </Menu.Item>
          <Menu.Separator className="my-1 h-px bg-line" />
          {/* Not a <form>: the menu unmounts on select, before a form could submit. */}
          <Menu.Item
            disabled={signingOut}
            onSelect={() => startSignOut(() => signOutAction())}
            className="flex w-full cursor-pointer items-center gap-2 rounded-lg px-3 py-2 outline-none data-disabled:opacity-60 data-highlighted:bg-primary-50"
          >
            <LogOut className="size-4 text-primary-400" aria-hidden />{" "}
            {signingOut ? "Signing out…" : "Sign out"}
          </Menu.Item>
        </Menu.Content>
      </Menu.Portal>
    </Menu.Root>
  );
}
