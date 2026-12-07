import { redirect } from "next/navigation";
import { PageHeader } from "@/components/layout/page-header";
import { Card } from "@/components/ui/card";
import { requireAdmin } from "@/server/auth/guards";
import { beginTwoFactorSetup } from "@/server/services/account";
import { ConfirmTwoFactorForm } from "./confirm-form";

export const metadata = { title: "Set up two-factor sign-in" };

/** Admin 2FA enrolment (NFR-1.4). Every visit makes a fresh secret until one is confirmed. */
export default async function TwoFactorPage() {
  const ctx = await requireAdmin({ allowWithout2fa: true });
  if (ctx.user.totpEnabled) redirect("/account");
  const { secret, qrDataUrl } = await beginTwoFactorSetup(ctx);
  const grouped = secret.match(/.{1,4}/g)!.join(" ");
  return (
    <>
      <PageHeader
        title="Set up two-factor sign-in"
        description="Admins need a code from an authenticator app each time they sign in."
      />
      <Card className="grid gap-6">
        <ol className="grid gap-2 text-sm">
          <li>
            <strong>1.</strong> Install an authenticator app on your phone, such as Google
            Authenticator or Microsoft Authenticator.
          </li>
          <li>
            <strong>2.</strong> In the app, add an account and scan this QR code.
          </li>
        </ol>
        <div className="flex flex-col items-center gap-3 tab:flex-row tab:items-start">
          {/* eslint-disable-next-line @next/next/no-img-element -- data URL generated on the server */}
          <img
            src={qrDataUrl}
            alt="QR code for your authenticator app"
            width={220}
            height={220}
            className="rounded-xl border border-line"
          />
          <div className="text-sm">
            <p className="text-muted">Can&apos;t scan? Enter this key instead:</p>
            <p className="mt-1 rounded-lg bg-page px-3 py-2 font-mono text-base tracking-wider break-all">
              {grouped}
            </p>
          </div>
        </div>
        <p className="text-sm">
          <strong>3.</strong> Enter the 6-digit code the app shows.
        </p>
        <ConfirmTwoFactorForm />
      </Card>
    </>
  );
}
