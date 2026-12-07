import "server-only";
import { CredentialsSignin } from "next-auth";
import { prisma, writeAudit } from "@/server/db";
import { env } from "@/server/env";
import { hitRateLimit } from "@/server/rate-limit";
import { decryptSecret } from "./crypto";
import { afterFailedLogin, isLocked } from "./lockout";
import { burnPasswordCheck, verifyPassword } from "./password";
import { verifyTotp } from "./totp";

/** Error codes the login form turns into messages. */
export type SignInErrorCode = "invalid" | "locked" | "totp_required" | "bad_code" | "rate_limited";

class SignInError extends CredentialsSignin {
  constructor(code: SignInErrorCode) {
    super();
    this.code = code;
  }
}

export interface SignInInput {
  email: string;
  password: string;
  code?: string;
  ip: string | null;
}

/**
 * Check credentials for Auth.js (FR-1.1, NFR-1.2, NFR-1.4, NFR-7.1).
 * Throws SignInError with a code; returns the user on success.
 */
export async function verifyCredentials(input: SignInInput) {
  const now = new Date();
  const email = input.email.trim().toLowerCase();
  const actor = { userId: null, ip: input.ip };

  if (input.ip && !(await hitRateLimit(`login:ip:${input.ip}`, 30, 15 * 60))) {
    throw new SignInError("rate_limited");
  }

  const user = await prisma.user.findUnique({ where: { email } });
  if (!user || !user.active || user.archivedAt || !user.passwordHash) {
    await burnPasswordCheck(input.password);
    await writeAudit(actor, {
      action: "sign_in_failed",
      entity: "User",
      entityId: user?.id,
      after: { email },
    });
    throw new SignInError("invalid");
  }

  if (isLocked(user.lockedUntil, now)) {
    await writeAudit(actor, {
      action: "sign_in_blocked_locked",
      entity: "User",
      entityId: user.id,
    });
    throw new SignInError("locked");
  }

  const recordFailure = async (reason: string) => {
    const next = afterFailedLogin(user, now);
    await prisma.user.update({
      where: { id: user.id },
      data: { failedLogins: next.failedLogins, lockedUntil: next.lockedUntil },
    });
    await writeAudit(actor, {
      action: "sign_in_failed",
      entity: "User",
      entityId: user.id,
      after: { reason },
    });
    if (next.justLocked) {
      await writeAudit(actor, {
        action: "account_locked",
        entity: "User",
        entityId: user.id,
        after: { until: next.lockedUntil },
      });
      throw new SignInError("locked");
    }
  };

  if (!(await verifyPassword(user.passwordHash, input.password))) {
    await recordFailure("password");
    throw new SignInError("invalid");
  }

  let totpLastStep = user.totpLastStep;
  if (user.role === "admin" && user.totpEnabledAt && user.totpSecret) {
    if (!input.code) throw new SignInError("totp_required");
    const secret = decryptSecret(user.totpSecret, env().AUTH_ENCRYPTION_KEY);
    const step = verifyTotp(secret, input.code, now.getTime(), user.totpLastStep);
    if (step === null) {
      await recordFailure("totp");
      throw new SignInError("bad_code");
    }
    totpLastStep = step;
  }

  await prisma.user.update({
    where: { id: user.id },
    data: { failedLogins: 0, lockedUntil: null, lastLoginAt: now, totpLastStep },
  });
  await writeAudit(
    { userId: user.id, ip: input.ip },
    { action: "sign_in", entity: "User", entityId: user.id },
  );

  return {
    id: user.id,
    email: user.email,
    name: user.name,
    role: user.role,
    sessionVersion: user.sessionVersion,
  };
}
