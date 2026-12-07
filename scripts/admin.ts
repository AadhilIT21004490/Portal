/**
 * Admin rescue commands for whoever runs the server, for when no other admin can help.
 *
 *   npm run admin -- link <email>        new set-password link (72 hours)
 *   npm run admin -- reset-2fa <email>   clear two-factor; set it up again at next sign-in
 *   npm run admin -- unlock <email>      clear the 15-minute lockout
 *
 * Each action is written to the audit log.
 */
import { setPasswordLink } from "./admin-links";
import { scriptDb } from "./db";

async function main() {
  const [command, rawEmail] = process.argv.slice(2);
  const email = rawEmail?.trim().toLowerCase();
  if (!command || !email || !["link", "reset-2fa", "unlock"].includes(command)) {
    console.log("Usage: npm run admin -- <link|reset-2fa|unlock> <email>");
    process.exit(1);
  }
  const db = scriptDb();
  try {
    const user = await db.user.findUnique({ where: { email } });
    if (!user || user.archivedAt) throw new Error(`No user with email ${email}`);
    const audit = (action: string) =>
      db.auditLog.create({
        data: { action, entity: "User", entityId: user.id, after: { via: "cli" } },
      });

    if (command === "link") {
      const link = await setPasswordLink(db, user.id);
      await audit("set_password_link_cli");
      console.log(`Set-password link for ${email} (valid 72 hours):\n${link}`);
    } else if (command === "reset-2fa") {
      await db.user.update({
        where: { id: user.id },
        data: {
          totpSecret: null,
          totpEnabledAt: null,
          totpLastStep: null,
          sessionVersion: { increment: 1 },
        },
      });
      await audit("two_factor_reset_cli");
      console.log(`Two-factor cleared for ${email}. They will set it up again at next sign-in.`);
    } else {
      await db.user.update({
        where: { id: user.id },
        data: { failedLogins: 0, lockedUntil: null },
      });
      await audit("unlock_cli");
      console.log(`Unlocked ${email}.`);
    }
  } finally {
    await db.$disconnect();
  }
}

main().catch((e) => {
  console.error(e instanceof Error ? e.message : e);
  process.exit(1);
});
