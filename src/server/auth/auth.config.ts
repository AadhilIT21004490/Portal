import type { NextAuthConfig } from "next-auth";

/**
 * Edge-safe part of the Auth.js config, shared with middleware.
 * Sessions are signed JWT cookies carrying the user id, role and session
 * version. The guards check the version against the database on every request,
 * so deactivating a user or changing a password signs them out everywhere,
 * which is what database sessions would give.
 */
export const authConfig = {
  pages: { signIn: "/login", error: "/login" },
  session: { strategy: "jwt", maxAge: 12 * 60 * 60 },
  trustHost: true,
  providers: [],
  callbacks: {
    jwt({ token, user }) {
      if (user) {
        token.uid = user.id!;
        token.role = user.role;
        token.sv = user.sessionVersion;
      }
      return token;
    },
    session({ session, token }) {
      session.user.id = token.uid;
      session.user.role = token.role;
      session.sv = token.sv;
      return session;
    },
    /** Optimistic redirect in middleware. The real checks are the guards (NFR-1.3). */
    authorized({ auth, request }) {
      const path = request.nextUrl.pathname;
      const role = auth?.user?.role;
      if (!role) return false;
      if (path.startsWith("/admin") && role !== "admin")
        return Response.redirect(new URL("/portal", request.nextUrl));
      if (path.startsWith("/portal") && role !== "student")
        return Response.redirect(new URL("/admin", request.nextUrl));
      return true;
    },
  },
} satisfies NextAuthConfig;
