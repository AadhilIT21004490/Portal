"use server";

import { headers } from "next/headers";
import { signOut } from "@/server/auth";
import { getCurrentUser } from "@/server/auth/guards";
import { ipFromHeaders } from "@/server/auth/request-ip";
import { writeAudit } from "@/server/db";

export async function signOutAction() {
  const user = await getCurrentUser();
  if (user) {
    await writeAudit(
      { userId: user.id, ip: ipFromHeaders(await headers()) },
      { action: "sign_out", entity: "User", entityId: user.id },
    );
  }
  await signOut({ redirectTo: "/login?done=out" });
}
