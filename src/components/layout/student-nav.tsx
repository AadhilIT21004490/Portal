"use client";

import { usePathname } from "next/navigation";
import { UnderlineTabs } from "@/components/kit/tabs";

const ITEMS = [
  { value: "/portal", label: "Home", href: "/portal" },
  { value: "/portal/classes", label: "My classes", href: "/portal/classes" },
  { value: "/portal/payments", label: "My payments", href: "/portal/payments" },
  { value: "/portal/notices", label: "Notices", href: "/portal/notices" },
  { value: "/portal/profile", label: "Profile", href: "/portal/profile" },
];

export function StudentNav() {
  const pathname = usePathname();
  const active =
    ITEMS.filter((i) => i.value !== "/portal" && pathname.startsWith(i.value))[0]?.value ??
    (pathname === "/portal" ? "/portal" : "");
  return <UnderlineTabs items={ITEMS} value={active} aria-label="Student portal" />;
}
