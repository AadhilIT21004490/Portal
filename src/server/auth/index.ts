import "server-only";
import NextAuth, { CredentialsSignin } from "next-auth";
import Credentials from "next-auth/providers/credentials";
import { authConfig } from "./auth.config";
import { ipFromHeaders } from "./request-ip";
import { verifyCredentials } from "./sign-in";

export const { handlers, auth, signIn, signOut } = NextAuth({
  ...authConfig,
  // Wrong passwords are expected and already in the audit log; do not log them as errors.
  logger: {
    error(error) {
      if (error instanceof CredentialsSignin || error.name === "CredentialsSignin") return;
      console.error(error);
    },
  },
  providers: [
    Credentials({
      credentials: { email: {}, password: {}, code: {} },
      async authorize(credentials, request) {
        const email = typeof credentials.email === "string" ? credentials.email : "";
        const password = typeof credentials.password === "string" ? credentials.password : "";
        const code =
          typeof credentials.code === "string" && credentials.code ? credentials.code : undefined;
        if (!email || !password) return null;
        return verifyCredentials({ email, password, code, ip: ipFromHeaders(request.headers) });
      },
    }),
  ],
});
