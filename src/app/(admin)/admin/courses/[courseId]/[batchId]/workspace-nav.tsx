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
 * Workspace sections as a tab bar under the batch header; it scrolls sideways
 * when the sections do not fit (NFR-4.1). The admin sidebar is the left column.
 */
export function WorkspaceNav({ base, sections }: { base: string; sections: WorkspaceSection[] }) {
  const pathname = usePathname();
  return (
    <nav aria-label="Workspace" className="min-w-0 border-b border-line">
      <ul className="-mx-4 no-scrollbar flex gap-1 overflow-x-auto px-4 tab:mx-0 tab:px-0">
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
                  "-mb-px flex h-11 items-center gap-2 border-b-2 px-3 text-sm font-medium whitespace-nowrap transition-colors",
                  active
                    ? "border-primary text-primary"
                    : "border-transparent text-muted hover:border-primary-200 hover:text-ink",
                )}
              >
                <Icon
                  className={cn("size-4 shrink-0", active ? "text-primary" : "text-primary-400")}
                  aria-hidden
                />
                {s.label}
              </Link>
            </li>
          );
        })}
      </ul>
    </nav>
  );
}
