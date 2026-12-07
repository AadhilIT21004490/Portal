import NextAuth from "next-auth";
import { authConfig } from "@/server/auth/auth.config";

/**
 * Fast redirect for signed-out users and wrong roles. This is only a first
 * line: every page, Server Action and Route Handler still calls a guard (NFR-1.3).
 */
export const { auth: middleware } = NextAuth(authConfig);

export const config = {
  matcher: ["/admin/:path*", "/portal/:path*", "/account/:path*"],
};
