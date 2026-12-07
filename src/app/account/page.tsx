import Link from "next/link";
import { ShieldCheck, ShieldAlert } from "lucide-react";
import { PageHeader } from "@/components/layout/page-header";
import { Card, CardTitle } from "@/components/ui/card";
import { Button } from "@/components/ui/button";
import { requireUser } from "@/server/auth/guards";
import { ChangePasswordForm } from "./change-password-form";

export const metadata = { title: "Account and security" };

export default async function AccountPage() {
  const { user } = await requireUser();
  return (
    <>
      <PageHeader title="Account and security" description={user.email} />
      <div className="grid gap-5">
        {user.role === "admin" && (
          <Card className="flex flex-wrap items-center justify-between gap-4">
            <div className="flex items-start gap-3">
              {user.totpEnabled ? (
                <ShieldCheck className="size-6 shrink-0 text-success" aria-hidden />
              ) : (
                <ShieldAlert className="size-6 shrink-0 text-danger" aria-hidden />
              )}
              <div>
                <CardTitle>Two-factor sign-in</CardTitle>
                <p className="mt-1 text-sm text-muted">
                  {user.totpEnabled
                    ? "On. You enter a code from your authenticator app when you sign in. If you lose your phone, ask another admin to reset it."
                    : "Required for admins. Set it up to use the admin portal."}
                </p>
              </div>
            </div>
            {!user.totpEnabled && (
              <Button asChild>
                <Link href="/account/two-factor">Set up now</Link>
              </Button>
            )}
          </Card>
        )}
        <Card>
          <CardTitle>Change password</CardTitle>
          <div className="mt-4">
            <ChangePasswordForm email={user.email} />
          </div>
        </Card>
        <Link
          href={user.role === "admin" ? "/admin" : "/portal"}
          className="text-sm text-primary hover:underline"
        >
          ← Back to {user.role === "admin" ? "the admin portal" : "your portal"}
        </Link>
      </div>
    </>
  );
}
