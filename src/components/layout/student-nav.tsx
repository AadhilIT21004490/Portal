"use client";

import { usePathname } from "next/navigation";
import { UnderlineTabs } from "@/components/kit/tabs";

export interface StudentNavItem {
  value: string;
  label: string;
  href: string;
}

/** Portal tabs; the layout passes only those the student has (FR-15.8, FR-15.9). */
export function StudentNav({ items }: { items: StudentNavItem[] }) {
  const pathname = usePathname();
  const active =
    items.filter((i) => i.value !== "/portal" && pathname.startsWith(i.value))[0]?.value ??
    (pathname === "/portal" ? "/portal" : "");
  return <UnderlineTabs items={items} value={active} aria-label="Student portal" />;
}
