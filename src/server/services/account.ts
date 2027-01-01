import "server-only";
import QRCode from "qrcode";
import type { RequestContext } from "@/server/auth/guards";
import { decryptSecret, encryptSecret } from "@/server/auth/crypto";
import { hashPassword, verifyPassword } from "@/server/auth/password";
import { consumeAuthToken, issueAuthToken } from "@/server/auth/tokens";
import { generateTotpSecret, otpauthUri, verifyTotp } from "@/server/auth/totp";
import { prisma, writeAudit } from "@/server/db";
import { sendTemplate } from "@/server/email/send";
import { env } from "@/server/env";
import { hitRateLimit } from "@/server/rate-limit";

/** Password and two-factor flows for the signed-in user (FR-1.1, NFR-1.2, NFR-1.4). */

export class AccountError extends Error {}

/** Change password. Signs out every session, including this one. */
export async function changePassword(ctx: RequestContext, current: string, next: string) {
  const user = await prisma.user.findUniqueOrThrow({ where: { id: ctx.user.id } });
  if (!user.passwordHash || !(await verifyPassword(user.passwordHash, current))) {
    throw new AccountError("Your current password is not correct");
  }
  await ctx.db.user.update({
    where: { id: user.id },
    data: {
      passwordHash: await hashPassword(next),
      mustChangePassword: false,
      sessionVersion: { increment: 1 },
    },
  });
}

/**
 * Start 2FA setup. A pending (not yet confirmed) secret is reused, so reloading
 * the page does not break a QR code already scanned into the app.
 * Only allowed while 2FA is off; resetting an enabled one is another admin's job.
 */
export async function beginTwoFactorSetup(ctx: RequestContext) {
  const user = await prisma.user.findUniqueOrThrow({ where: { id: ctx.user.id } });
  if (user.totpEnabledAt) throw new AccountError("Two-factor sign-in is already on");
  const key = env().AUTH_ENCRYPTION_KEY;
  let stored = user.totpSecret;
  if (!stored) {
    // Write only if still empty: two renders at once (two tabs, a prefetch) must
    // not each store a different secret and show a key that is no longer saved.
    await prisma.user.updateMany({
      where: { id: user.id, totpSecret: null, totpEnabledAt: null },
      data: { totpSecret: encryptSecret(generateTotpSecret(), key) },
    });
    ({ totpSecret: stored } = await prisma.user.findUniqueOrThrow({
      where: { id: user.id },
      select: { totpSecret: true },
    }));
    if (!stored) throw new AccountError("Start the setup again");
  }
  const secret = decryptSecret(stored, key);
  const uri = otpauthUri(secret, user.email);
  return {
    secret,
    qrDataUrl: await QRCode.toDataURL(uri, { margin: 1, width: 220, color: { dark: "#0F3590" } }),
  };
}

export async function confirmTwoFactor(ctx: RequestContext, code: string) {
  const user = await prisma.user.findUniqueOrThrow({ where: { id: ctx.user.id } });
  if (user.totpEnabledAt) return;
  if (!user.totpSecret) throw new AccountError("Start the setup again");
  const secret = decryptSecret(user.totpSecret, env().AUTH_ENCRYPTION_KEY);
  const step = verifyTotp(secret, code, Date.now());
  if (step === null)
    throw new AccountError("That code is not right. Check the time on your phone and try again.");
  await ctx.db.user.update({
    where: { id: user.id },
    data: { totpEnabledAt: new Date(), totpLastStep: step },
  });
}

/**
 * Forgot password, for students only (FR-1.1, D-9). Always reports success so the
 * form does not reveal which emails have accounts, or which belong to admins.
 * Rate limited by IP and by email (NFR-1.6).
 */
export async function requestPasswordReset(emailInput: string, ip: string | null) {
  const email = emailInput.trim().toLowerCase();
  if (ip && !(await hitRateLimit(`reset:ip:${ip}`, 10, 60 * 60))) return;
  if (!(await hitRateLimit(`reset:email:${email}`, 3, 60 * 60))) return;
  const user = await prisma.user.findUnique({ where: { email } });
  if (!user || user.role !== "student" || !user.active || user.archivedAt) return;
  // Someone who never set a password gets a fresh set-password link instead.
  const purpose = user.passwordHash ? "password_reset" : "set_password";
  const token = await issueAuthToken(user.id, purpose);
  const path = purpose === "password_reset" ? "reset-password" : "set-password";
  await sendTemplate("password_reset", user.email, {
    name: user.name,
    action_url: `${env().APP_URL}/${path}?token=${token}`,
  });
  await writeAudit(
    { userId: null, ip },
    { action: "password_reset_requested", entity: "User", entityId: user.id },
  );
}

/** Set a password from an emailed link (reset or first time). Unlocks and signs out old sessions. */
export async function setPasswordWithToken(
  token: string,
  purpose: "password_reset" | "set_password",
  password: string,
  ip: string | null,
) {
  const userId = await consumeAuthToken(token, purpose);
  if (!userId)
    throw new AccountError("This link has expired or was already used. Ask for a new one.");
  await prisma.user.update({
    where: { id: userId },
    data: {
      passwordHash: await hashPassword(password),
      failedLogins: 0,
      lockedUntil: null,
      mustChangePassword: false,
      sessionVersion: { increment: 1 },
    },
  });
  await writeAudit(
    { userId, ip },
    {
      action: purpose === "password_reset" ? "password_reset" : "password_set",
      entity: "User",
      entityId: userId,
    },
  );
}
