import { AppShell } from "@/components/layout/app-shell";
import { requireUser } from "@/server/auth/guards";

export const metadata = { title: { default: "Account", template: "%s · ACL Academy" } };

export default async function AccountLayout({ children }: { children: React.ReactNode }) {
  const { user } = await requireUser();
  return (
    <AppShell user={user}>
      <div className="max-w-2xl">{children}</div>
    </AppShell>
  );
}
