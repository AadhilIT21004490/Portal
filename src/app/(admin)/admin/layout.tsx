import type { Metadata } from "next";
import { SignedInBar } from "@/components/layout/signed-in-bar";
import { SiteFooter } from "@/components/layout/site-footer";
import { requireAdmin } from "@/server/auth/guards";
import { AdminNav } from "./admin-nav";

export const metadata: Metadata = { title: { default: "Admin", template: "%s · ACL Admin" } };

// Layout check is for navigation; every admin page and Server Action calls requireAdmin() too (NFR-1.3).
export default async function AdminLayout({ children }: { children: React.ReactNode }) {
  const { user } = await requireAdmin();
  return (
    <div className="flex min-h-dvh flex-col">
      <SignedInBar user={user} />
      <div className="mx-auto flex w-full max-w-7xl flex-1 flex-col gap-5 px-4 py-5 nav:flex-row nav:gap-8 nav:py-8">
        <AdminNav />
        <main id="main" className="min-w-0 flex-1">
          {children}
        </main>
      </div>
      <SiteFooter />
    </div>
  );
}
