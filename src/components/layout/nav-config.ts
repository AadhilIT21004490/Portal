import type { PortalTab } from "@/components/portal/links";

/** Sidebar entries. Plain data (icon by key) so server layouts can pass them to client nav. */
export type NavIconKey =
  | "dashboard"
  | "insights"
  | "registrations"
  | "students"
  | "payments"
  | "refunds"
  | "finance"
  | "expenses"
  | "notices"
  | "users"
  | "settings"
  | "audit"
  | "uikit"
  | "home"
  | "classes"
  | "mocks"
  | "assessments"
  | "wallet"
  | "profile"
  | "account"
  | "notifications";

export interface NavItem {
  href: string;
  label: string;
  icon: NavIconKey;
  /** Match only the exact path (for index routes like /admin). */
  exact?: boolean;
}

export interface NavGroup {
  label: string;
  items: NavItem[];
}

export const ADMIN_NAV: NavGroup[] = [
  {
    label: "Overview",
    items: [
      { href: "/admin", label: "Dashboard", icon: "dashboard", exact: true },
      { href: "/admin/insights", label: "Insights", icon: "insights" },
      { href: "/admin/registrations", label: "Registrations", icon: "registrations" },
      { href: "/admin/students", label: "Students", icon: "students" },
      { href: "/admin/notices", label: "Notices", icon: "notices" },
    ],
  },
  {
    label: "Money",
    items: [
      { href: "/admin/payments", label: "All payments", icon: "payments" },
      { href: "/admin/refunds", label: "Refunds", icon: "refunds" },
      { href: "/admin/finance", label: "Finance", icon: "finance" },
      { href: "/admin/expenses", label: "Expenses", icon: "expenses" },
    ],
  },
  {
    label: "System",
    items: [
      { href: "/admin/users", label: "Admin users", icon: "users" },
      { href: "/admin/settings", label: "Settings", icon: "settings" },
      { href: "/admin/audit", label: "Audit log", icon: "audit" },
      { href: "/admin/ui-kit", label: "UI kit", icon: "uikit" },
    ],
  },
];

const PORTAL_ICONS: Record<PortalTab, NavIconKey> = {
  home: "home",
  classes: "classes",
  mocks: "mocks",
  assessments: "assessments",
  payments: "wallet",
  notices: "notices",
  profile: "profile",
};

/** The student's sidebar: only the tabs they have (FR-15.8, FR-15.9). */
export function studentNav(tabs: { value: PortalTab; label: string }[]): NavGroup[] {
  return [
    {
      label: "My portal",
      items: tabs.map((t) => ({
        href: t.value === "home" ? "/portal" : `/portal/${t.value}`,
        label: t.label,
        icon: PORTAL_ICONS[t.value],
        exact: t.value === "home",
      })),
    },
  ];
}
