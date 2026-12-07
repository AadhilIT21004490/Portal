import { config } from "dotenv";
import { defineConfig } from "prisma/config";

// Prisma 7 does not load env files itself. Next.js uses .env.local, so load that first.
config({ path: [".env.local", ".env"], quiet: true });

export default defineConfig({
  schema: "prisma/schema.prisma",
  migrations: {
    path: "prisma/migrations",
    seed: "tsx prisma/seed.ts",
  },
  // Migrations need a direct (non-pooled) connection. On Supabase that is DIRECT_URL;
  // the app itself uses the pooled DATABASE_URL. Left undefined in CI, where only
  // `prisma generate` runs.
  datasource: { url: process.env.DIRECT_URL ?? process.env.DATABASE_URL },
});
