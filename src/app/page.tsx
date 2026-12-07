import { redirect } from "next/navigation";
import { getCurrentUser } from "@/server/auth/guards";

/** Send each person to their own portal. */
export default async function Home() {
  const user = await getCurrentUser();
  if (!user) redirect("/login");
  redirect(user.role === "admin" ? "/admin" : "/portal");
}
