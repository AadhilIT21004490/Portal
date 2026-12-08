import type { Metadata } from "next";
import { AppShell } from "@/components/layout/app-shell";
import { requireAdmin } from "@/server/auth/guards";

export const metadata: Metadata = { title: { default: "Admin", template: "%s · ACL Admin" } };

// Layout check is for navigation; every admin page and Server Action calls requireAdmin() too (NFR-1.3).
export default async function AdminLayout({ children }: { children: React.ReactNode }) {
  const { user } = await requireAdmin();
  return <AppShell user={user}>{children}</AppShell>;
}
