/**
 * Seed (Phase 1): default settings and the first admin.
 * The first admin gets a set-password link printed here; no password is ever
 * stored in env files or the repo (NFR-1.8).
 *
 *   SEED_ADMIN_EMAIL=owner@aclacademysl.com SEED_ADMIN_NAME="ACL Owner" npx prisma db seed
 */
import { ACL_CONTACT } from "../src/config/contact";
import { setPasswordLink } from "../scripts/admin-links";
import { scriptDb } from "../scripts/db";

async function main() {
  const db = scriptDb();
  try {
    if (!(await db.setting.findUnique({ where: { key: "contact" } }))) {
      await db.setting.create({ data: { key: "contact", value: { ...ACL_CONTACT } } });
      console.log("✓ Default contact details saved");
    }

    const admins = await db.user.count({ where: { role: "admin", archivedAt: null } });
    if (admins > 0) {
      console.log(`✓ ${admins} admin(s) already exist; no admin created`);
      return;
    }
    const email = process.env.SEED_ADMIN_EMAIL?.trim().toLowerCase();
    const name = process.env.SEED_ADMIN_NAME?.trim();
    if (!email || !name) {
      console.log(
        "! No admin yet. Set SEED_ADMIN_EMAIL and SEED_ADMIN_NAME and run the seed again.",
      );
      return;
    }
    const user = await db.user.create({ data: { email, name, role: "admin" } });
    await db.auditLog.create({
      data: {
        action: "create",
        entity: "User",
        entityId: user.id,
        after: { email, name, role: "admin", via: "seed" },
      },
    });
    console.log(`✓ First admin created: ${name} <${email}>`);
    console.log(
      `\n  Set the password here (valid 72 hours):\n  ${await setPasswordLink(db, user.id)}\n`,
    );
  } finally {
    await db.$disconnect();
  }
}

main().catch((e) => {
  console.error(e);
  process.exit(1);
});
