import "server-only";
import type { AuthTokenPurpose } from "@/generated/prisma/client";
import { prisma } from "@/server/db";
import { hashToken, randomToken } from "./crypto";

/** Link lifetimes: reset links are short; first-time set-password links last 3 days. */
export const TOKEN_TTL_MS: Record<AuthTokenPurpose, number> = {
  password_reset: 60 * 60 * 1000,
  set_password: 72 * 60 * 60 * 1000,
};

/** Issue a one-time link token. Earlier unused tokens of the same purpose stop working. */
export async function issueAuthToken(userId: string, purpose: AuthTokenPurpose): Promise<string> {
  const token = randomToken();
  const now = new Date();
  await prisma.$transaction([
    prisma.authToken.updateMany({
      where: { userId, purpose, usedAt: null, archivedAt: null },
      data: { archivedAt: now },
    }),
    prisma.authToken.create({
      data: {
        userId,
        purpose,
        tokenHash: hashToken(token),
        expiresAt: new Date(now.getTime() + TOKEN_TTL_MS[purpose]),
      },
    }),
  ]);
  return token;
}

/** Look up a token without using it (to show the form or an "expired" message). */
export async function peekAuthToken(token: string, purpose: AuthTokenPurpose) {
  const row = await prisma.authToken.findUnique({
    where: { tokenHash: hashToken(token) },
    include: { user: true },
  });
  if (
    !row ||
    row.purpose !== purpose ||
    row.usedAt ||
    row.archivedAt ||
    row.expiresAt <= new Date()
  )
    return null;
  if (!row.user.active || row.user.archivedAt) return null;
  // Reset links are for students only (D-9); admins use set-password links from an invite or the CLI.
  if (purpose === "password_reset" && row.user.role !== "student") return null;
  return row;
}

/** Mark a token used, once. Returns the user id, or null if it was not valid. */
export async function consumeAuthToken(
  token: string,
  purpose: AuthTokenPurpose,
): Promise<string | null> {
  const row = await peekAuthToken(token, purpose);
  if (!row) return null;
  const { count } = await prisma.authToken.updateMany({
    where: { id: row.id, usedAt: null },
    data: { usedAt: new Date() },
  });
  return count === 1 ? row.userId : null;
}
