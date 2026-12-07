import { Card, CardTitle } from "@/components/ui/card";
import { requireAdmin } from "@/server/auth/guards";
import { getContact, getTaxRatePercent } from "@/server/services/settings";
import { ContactForm, TaxRateForm } from "./general-forms";

export const metadata = { title: "Settings" };

export default async function GeneralSettingsPage() {
  await requireAdmin();
  const [percent, contact] = await Promise.all([getTaxRatePercent(), getContact()]);
  return (
    <div className="grid gap-5">
      <Card>
        <CardTitle>Tax</CardTitle>
        <div className="mt-4">
          <TaxRateForm percent={percent} />
        </div>
      </Card>
      <Card>
        <CardTitle>Contact details</CardTitle>
        <p className="mt-1 text-sm text-muted">
          Shown in every page footer and in emails (FR-14.2).
        </p>
        <div className="mt-4">
          <ContactForm contact={contact} />
        </div>
      </Card>
    </div>
  );
}
