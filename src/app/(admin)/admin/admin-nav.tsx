"use client";

import {
  Banknote,
  ClipboardList,
  FileClock,
  LayoutDashboard,
  Megaphone,
  Palette,
  Receipt,
  RotateCcw,
  Settings,
  ShieldCheck,
  TrendingUp,
  Users,
} from "lucide-react";
import { SideNav, type NavItem } from "@/components/layout/side-nav";

const ITEMS: NavItem[] = [
  { href: "/admin", label: "Dashboard", icon: LayoutDashboard, exact: true },
  { href: "/admin/registrations", label: "Registrations", icon: ClipboardList },
  { href: "/admin/students", label: "Students", icon: Users },
  { href: "/admin/payments", label: "All payments", icon: Banknote },
  { href: "/admin/refunds", label: "Refunds", icon: RotateCcw },
  { href: "/admin/finance", label: "Finance", icon: TrendingUp },
  { href: "/admin/expenses", label: "Expenses", icon: Receipt },
  { href: "/admin/notices", label: "Notices", icon: Megaphone },
  { href: "/admin/users", label: "Admin users", icon: ShieldCheck },
  { href: "/admin/settings", label: "Settings", icon: Settings },
  { href: "/admin/audit", label: "Audit log", icon: FileClock },
  { href: "/admin/ui-kit", label: "UI kit", icon: Palette },
];

export function AdminNav() {
  return <SideNav items={ITEMS} label="Admin" />;
}
