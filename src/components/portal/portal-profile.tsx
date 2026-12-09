import { Card, CardTitle } from "@/components/ui/card";
import { ChangePasswordForm } from "@/app/account/change-password-form";
import { TIME_ZONES } from "@/lib/registration";
import type { PortalData } from "@/server/services/portal";
import { ContactForm } from "./contact-form";
import { MyDataCard } from "./my-data-card";

/** FR-15.10: view details; change phone, location and password. Read-only in the admin preview. */
export function PortalProfile({ data, readOnly }: { data: PortalData; readOnly: boolean }) {
  const s = data.student;
  const zone = TIME_ZONES.find((t) => t.value === s.timezone)?.label ?? "Sri Lanka time";
  return (
    <div className="grid gap-5 tab:grid-cols-2">
      <Card>
        <CardTitle>Your details</CardTitle>
        <dl className="mt-3 grid gap-3 text-sm">
          <Row label="Name" value={s.fullName} />
          <Row label="Email (your username)" value={s.email} />
          {readOnly && (
            <>
              <Row label="WhatsApp" value={s.whatsapp} />
              <Row label="Location" value={[s.city, s.country].filter(Boolean).join(", ") || "—"} />
              <Row label="Time zone" value={zone} />
            </>
          )}
        </dl>
        <p className="mt-3 text-xs text-muted">
          To change your name or email, contact ACL on WhatsApp or by email.
        </p>
      </Card>
      {!readOnly && (
        <>
          <Card>
            <CardTitle>Phone and location</CardTitle>
            <div className="mt-4">
              <ContactForm
                values={{
                  whatsapp: s.whatsapp,
                  country: s.country ?? "",
                  city: s.city ?? "",
                  timezone: s.timezone ?? "",
                }}
              />
            </div>
          </Card>
          <Card className="tab:col-span-2">
            <CardTitle>Change password</CardTitle>
            <div className="mt-4 max-w-md">
              <ChangePasswordForm email={s.email} />
            </div>
          </Card>
          <MyDataCard />
        </>
      )}
    </div>
  );
}

function Row({ label, value }: { label: string; value: string }) {
  return (
    <div>
      <dt className="text-xs text-muted">{label}</dt>
      <dd className="font-medium break-words">{value}</dd>
    </div>
  );
}
