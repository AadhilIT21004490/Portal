import { redirect } from "next/navigation";
import { getCurrentUser } from "@/server/auth/guards";
import { LoginForm } from "./login-form";

export const metadata = { title: "Sign in" };

const NOTICES: Record<string, string> = {
  set: "Your password is set. Sign in to continue.",
  reset: "Your password has been reset. Sign in with your new password.",
  changed: "Your password has been changed. Sign in again.",
  out: "You have signed out.",
};

export default async function LoginPage({
  searchParams,
}: {
  searchParams: Promise<{ next?: string; callbackUrl?: string; done?: string }>;
}) {
  const sp = await searchParams;
  if (await getCurrentUser()) redirect("/");
  let next = sp.next ?? "/";
  if (sp.callbackUrl) {
    try {
      next = new URL(sp.callbackUrl, "http://x").pathname;
    } catch {
      next = "/";
    }
  }
  return <LoginForm next={next} notice={sp.done ? NOTICES[sp.done] : undefined} />;
}
