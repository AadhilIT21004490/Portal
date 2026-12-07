import { SignedInBar } from "@/components/layout/signed-in-bar";
import { SiteFooter } from "@/components/layout/site-footer";
import { requireUser } from "@/server/auth/guards";

export const metadata = { title: { default: "Account", template: "%s · ACL Academy" } };

export default async function AccountLayout({ children }: { children: React.ReactNode }) {
  const { user } = await requireUser();
  return (
    <div className="flex min-h-dvh flex-col">
      <SignedInBar user={user} />
      <main id="main" className="mx-auto w-full max-w-2xl flex-1 px-4 py-8">
        {children}
      </main>
      <SiteFooter />
    </div>
  );
}
