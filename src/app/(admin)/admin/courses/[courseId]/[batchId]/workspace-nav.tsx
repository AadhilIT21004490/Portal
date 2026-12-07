"use client";

import Link from "next/link";
import { usePathname } from "next/navigation";
import {
  CalendarClock,
  ClipboardCheck,
  Eye,
  FileText,
  type LucideIcon,
  Megaphone,
  Presentation,
  Settings,
  Users,
  Wallet,
} from "lucide-react";
import { cn } from "@/lib/cn";
import type { WorkspaceSection } from "@/lib/courses";

const ICONS: Record<string, LucideIcon> = {
  students: Users,
  candidates: Users,
  classes: Presentation,
  schedule: CalendarClock,
  reports: FileText,
  assessments: ClipboardCheck,
  payments: Wallet,
  notices: Megaphone,
  settings: Settings,
  preview: Eye,
};

/**
 * Workspace sidebar: a column from 1280 px (beside the admin sidebar), scrolling
 * chips below that (NFR-4.1).
 */
export function WorkspaceNav({ base, sections }: { base: string; sections: WorkspaceSection[] }) {
  const pathname = usePathname();
  return (
    <nav aria-label="Workspace" className="min-w-0 xl:w-52">
      <ul className="-mx-4 no-scrollbar flex gap-2 overflow-x-auto px-4 pb-1 xl:mx-0 xl:flex-col xl:gap-0.5 xl:overflow-visible xl:px-0">
        {sections.map((s, i) => {
          const href = `${base}/${s.slug}`;
          // The bare workspace URL shows the first section.
          const active =
            pathname === href || pathname.startsWith(`${href}/`) || (i === 0 && pathname === base);
          const Icon = ICONS[s.slug] ?? FileText;
          return (
            <li key={s.slug} className="shrink-0">
              <Link
                href={href}
                aria-current={active ? "page" : undefined}
                className={cn(
                  "flex h-9 items-center gap-2.5 rounded-full border px-3.5 text-sm font-medium whitespace-nowrap transition-colors xl:h-10 xl:rounded-xl xl:border-0",
                  active
                    ? "border-primary-100 bg-primary-50 text-primary"
                    : "border-line bg-white text-muted hover:text-ink xl:bg-transparent xl:hover:bg-white",
                )}
              >
                <Icon className="size-4 shrink-0 text-primary-400" aria-hidden />
                {s.label}
              </Link>
            </li>
          );
        })}
      </ul>
    </nav>
  );
}
