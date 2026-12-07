import type { DefaultSession } from "next-auth";

declare module "next-auth" {
  interface User {
    role: "admin" | "student";
    sessionVersion: number;
  }
  interface Session {
    user: { id: string; role: "admin" | "student" } & DefaultSession["user"];
    sv: number;
  }
}

declare module "@auth/core/jwt" {
  interface JWT {
    uid: string;
    role: "admin" | "student";
    sv: number;
  }
}
