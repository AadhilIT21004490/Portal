import type { PrismaClient } from "../src/generated/prisma/client";
import { hashToken, randomToken } from "../src/server/auth/crypto";
import { appUrl } from "./db";

/** Issue a 72-hour set-password link (same rules as src/server/auth/tokens.ts). */
export async function setPasswordLink(db: PrismaClient, userId: string): Promise<string> {
  const token = randomToken();
  const now = new Date();
  await db.$transaction([
    db.authToken.updateMany({
      where: { userId, purpose: "set_password", usedAt: null, archivedAt: null },
      data: { archivedAt: now },
    }),
    db.authToken.create({
      data: {
        userId,
        purpose: "set_password",
        tokenHash: hashToken(token),
        expiresAt: new Date(now.getTime() + 72 * 3600_000),
      },
    }),
  ]);
  return `${appUrl()}/set-password?token=${token}`;
}
