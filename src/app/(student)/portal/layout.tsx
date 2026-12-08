import type { Metadata } from "next";
import { AppShell } from "@/components/layout/app-shell";
import { requireStudent } from "@/server/auth/guards";

export const metadata: Metadata = { title: { default: "My portal", template: "%s · ACL Academy" } };

// Every student query also filters to the signed-in student's own records (FR-1.3).
export default async function StudentLayout({ children }: { children: React.ReactNode }) {
  const { user } = await requireStudent();
  return <AppShell user={user}>{children}</AppShell>;
}
