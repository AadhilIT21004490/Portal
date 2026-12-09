import "server-only";
import NextAuth, { CredentialsSignin } from "next-auth";
import Credentials from "next-auth/providers/credentials";
import { authConfig } from "./auth.config";
import { credentialsSchema } from "./password-policy";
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
        // NFR-1.6: bounded inputs, so a huge password is never hashed.
        const parsed = credentialsSchema.safeParse(credentials);
        if (!parsed.success) return null;
        const { email, password, code } = parsed.data;
        return verifyCredentials({
          email,
          password,
          code: code || undefined,
          ip: ipFromHeaders(request.headers),
        });
      },
    }),
  ],
});
