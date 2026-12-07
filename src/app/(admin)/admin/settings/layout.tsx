import { PageHeader } from "@/components/layout/page-header";
import { requireAdmin } from "@/server/auth/guards";
import { SettingsTabs } from "./settings-tabs";

export default async function SettingsLayout({ children }: { children: React.ReactNode }) {
  await requireAdmin();
  return (
    <>
      <PageHeader title="Settings" description="Every change here is recorded in the audit log." />
      <SettingsTabs />
      <div className="mt-6">{children}</div>
    </>
  );
}
