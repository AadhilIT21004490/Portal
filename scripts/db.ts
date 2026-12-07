import { config } from "dotenv";
import { PrismaPg } from "@prisma/adapter-pg";
import { PrismaClient } from "../src/generated/prisma/client";

config({ path: [".env.local", ".env"], quiet: true });

/** Prisma client for command-line scripts (seed, admin rescue). Not for the app. */
export function scriptDb() {
  const url = process.env.DIRECT_URL ?? process.env.DATABASE_URL;
  if (!url) throw new Error("Set DATABASE_URL (and DIRECT_URL on Supabase) in .env.local");
  return new PrismaClient({ adapter: new PrismaPg({ connectionString: url }) });
}

export function appUrl() {
  return (process.env.APP_URL ?? "http://localhost:3000").replace(/\/$/, "");
}
