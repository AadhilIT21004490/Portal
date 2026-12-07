import { peekAuthToken } from "@/server/auth/tokens";
import { ExpiredLink, SetPasswordForm } from "../set-password-form";

export const metadata = { title: "Reset password", referrer: "no-referrer" };

export default async function Page({
  searchParams,
}: {
  searchParams: Promise<{ token?: string }>;
}) {
  const { token = "" } = await searchParams;
  const row = token ? await peekAuthToken(token, "password_reset") : null;
  if (!row) return <ExpiredLink />;
  return <SetPasswordForm token={token} purpose="password_reset" email={row.user.email} />;
}
