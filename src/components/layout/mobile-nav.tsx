"use client";

import * as React from "react";
import * as DialogPrimitive from "@radix-ui/react-dialog";
import { Menu, X } from "lucide-react";
import { Logo } from "./logo";
import type { NavGroup } from "./nav-config";
import { SideNav } from "./side-nav";

/** Below 900 px the sidebar is a drawer behind a menu button (NFR-4.1). */
export function MobileNav({
  groups,
  label,
  home,
}: {
  groups: NavGroup[];
  label: string;
  home: string;
}) {
  const [open, setOpen] = React.useState(false);
  return (
    <DialogPrimitive.Root open={open} onOpenChange={setOpen}>
      <DialogPrimitive.Trigger
        className="flex size-10 items-center justify-center rounded-xl text-primary hover:bg-primary-50 nav:hidden"
        aria-label="Open menu"
      >
        <Menu className="size-5" aria-hidden />
      </DialogPrimitive.Trigger>
      <DialogPrimitive.Portal>
        <DialogPrimitive.Overlay className="fixed inset-0 z-50 bg-primary-950/40 data-[state=open]:animate-[fade-in_150ms_ease-out]" />
        <DialogPrimitive.Content
          className="fixed inset-y-0 left-0 z-50 flex w-72 max-w-[85vw] flex-col bg-white shadow-2xl data-[state=open]:animate-[slide-in-left_200ms_ease-out]"
          aria-describedby={undefined}
        >
          <DialogPrimitive.Title className="sr-only">Menu</DialogPrimitive.Title>
          <div className="flex h-16 shrink-0 items-center justify-between border-b border-line px-4">
            <Logo href={home} />
            <DialogPrimitive.Close
              className="flex size-9 items-center justify-center rounded-lg text-muted hover:bg-primary-50"
              aria-label="Close menu"
            >
              <X className="size-5" aria-hidden />
            </DialogPrimitive.Close>
          </div>
          <div className="flex-1 overflow-y-auto p-3">
            <SideNav groups={groups} label={label} onNavigate={() => setOpen(false)} />
          </div>
        </DialogPrimitive.Content>
      </DialogPrimitive.Portal>
    </DialogPrimitive.Root>
  );
}
