import "server-only";
import { z } from "zod";
import type { RequestContext } from "@/server/auth/guards";
import { issueAuthToken } from "@/server/auth/tokens";
import { prisma } from "@/server/db";
import { sendTemplate } from "@/server/email/send";
import { env } from "@/server/env";

/** Admin user management (FR-1.4). Every admin has full rights (A1.3). */

export const adminInputSchema = z.object({
  name: z.string().trim().min(2, "Enter a name").max(100),
  email: z.email("Enter a valid email").trim().toLowerCase(),
  phone: z
    .string()
    .trim()
    .max(30)
    .nullish()
    .transform((v) => v || null),
});

export class AdminUserError extends Error {}

export function listAdmins() {
  return prisma.user.findMany({
    where: { role: "admin", archivedAt: null },
    orderBy: [{ active: "desc" }, { name: "asc" }],
    select: {
      id: true,
      name: true,
      email: true,
      phone: true,
      active: true,
      totpEnabledAt: true,
      lastLoginAt: true,
      passwordHash: true,
      lockedUntil: true,
    },
  });
}

async function sendInvite(ctx: RequestContext, user: { id: string; name: string; email: string }) {
  const token = await issueAuthToken(user.id, "set_password");
  await sendTemplate("admin_invite", user.email, {
    name: user.name,
    inviter: ctx.user.name,
    action_url: `${env().APP_URL}/set-password?token=${token}`,
  });
}

export async function createAdmin(ctx: RequestContext, input: z.input<typeof adminInputSchema>) {
  const data = adminInputSchema.parse(input);
  const clash = await prisma.user.findUnique({ where: { email: data.email } });
  if (clash) throw new AdminUserError("Someone already uses that email address");
  const user = await ctx.db.user.create({ data: { ...data, role: "admin" } });
  await sendInvite(ctx, user);
  return user;
}

export async function updateAdmin(
  ctx: RequestContext,
  id: string,
  input: z.input<typeof adminInputSchema>,
) {
  const data = adminInputSchema.parse(input);
  const target = await prisma.user.findUnique({ where: { id } });
  if (!target || target.role !== "admin" || target.archivedAt)
    throw new AdminUserError("Admin not found");
  if (data.email !== target.email) {
    const clash = await prisma.user.findUnique({ where: { email: data.email } });
    if (clash) throw new AdminUserError("Someone already uses that email address");
  }
  return ctx.db.user.update({ where: { id }, data });
}

/** Deactivate or reactivate. Deactivating signs the admin out everywhere. */
export async function setAdminActive(ctx: RequestContext, id: string, active: boolean) {
  const target = await prisma.user.findUnique({ where: { id } });
  if (!target || target.role !== "admin" || target.archivedAt)
    throw new AdminUserError("Admin not found");
  if (!active) {
    if (id === ctx.user.id) throw new AdminUserError("You cannot deactivate your own account");
    const others = await prisma.user.count({
      where: { role: "admin", active: true, archivedAt: null, id: { not: id } },
    });
    if (others === 0) throw new AdminUserError("There must be at least one active admin");
  }
  return ctx.db.user.update({
    where: { id },
    data: active ? { active: true } : { active: false, sessionVersion: { increment: 1 } },
  });
}

/** Clear another admin's 2FA (lost phone). They set it up again at next sign-in. */
export async function resetAdminTwoFactor(ctx: RequestContext, id: string) {
  if (id === ctx.user.id)
    throw new AdminUserError("Ask another admin to reset your two-factor sign-in");
  const target = await prisma.user.findUnique({ where: { id } });
  if (!target || target.role !== "admin") throw new AdminUserError("Admin not found");
  return ctx.db.user.update({
    where: { id },
    data: {
      totpSecret: null,
      totpEnabledAt: null,
      totpLastStep: null,
      sessionVersion: { increment: 1 },
    },
  });
}

/** Unlock after 5 failed sign-ins, without waiting 15 minutes. */
export async function unlockAdmin(ctx: RequestContext, id: string) {
  return ctx.db.user.update({ where: { id }, data: { failedLogins: 0, lockedUntil: null } });
}

export async function resendInvite(ctx: RequestContext, id: string) {
  const target = await prisma.user.findUnique({ where: { id } });
  if (!target || target.role !== "admin" || !target.active)
    throw new AdminUserError("Admin not found");
  if (target.passwordHash) throw new AdminUserError("This admin has already set a password");
  await sendInvite(ctx, target);
}
