// Fails if any public table has Row Level Security off (Supabase Data API exposure).
import { scriptDb } from "./db";

async function main() {
  const db = scriptDb();
  const rows = await db.$queryRaw<{ tablename: string }[]>`
    SELECT tablename FROM pg_tables WHERE schemaname = 'public' AND NOT rowsecurity`;
  await db.$disconnect();
  if (rows.length) {
    console.error("RLS is off on:", rows.map((r) => r.tablename).join(", "));
    process.exit(1);
  }
  console.log("✓ RLS is on for every public table");
}
main();
