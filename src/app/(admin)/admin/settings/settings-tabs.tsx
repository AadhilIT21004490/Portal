"use client";

import { usePathname } from "next/navigation";
import { PillTabs } from "@/components/kit/tabs";

const ITEMS = [
  { value: "/admin/settings", label: "General", href: "/admin/settings" },
  {
    value: "/admin/settings/exchange-rates",
    label: "Exchange rates",
    href: "/admin/settings/exchange-rates",
  },
  {
    value: "/admin/settings/email-templates",
    label: "Email templates",
    href: "/admin/settings/email-templates",
  },
  { value: "/admin/settings/documents", label: "Documents", href: "/admin/settings/documents" },
];

export function SettingsTabs() {
  const path = usePathname();
  return (
    <PillTabs
      aria-label="Settings sections"
      items={ITEMS}
      value={ITEMS.find((i) => i.value === path)?.value ?? ""}
    />
  );
}
