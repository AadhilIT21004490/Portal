import "server-only";
import { prisma } from "@/server/db";

/** In-app notifications behind the bell (FR-17.1). */

export async function notify(
  userIds: string[],
  n: { type: string; title: string; body?: string; link?: string },
) {
  if (!userIds.length) return;
  await prisma.notification.createMany({
    data: userIds.map((userId) => ({
      userId,
      type: n.type,
      title: n.title,
      body: n.body,
      link: n.link,
    })),
  });
}

/** Notify every active admin, e.g. of a new registration or payment upload. */
export async function notifyAdmins(n: {
  type: string;
  title: string;
  body?: string;
  link?: string;
}) {
  const admins = await prisma.user.findMany({
    where: { role: "admin", active: true, archivedAt: null },
    select: { id: true },
  });
  await notify(
    admins.map((a) => a.id),
    n,
  );
}

export function unreadCount(userId: string) {
  return prisma.notification.count({ where: { userId, readAt: null, archivedAt: null } });
}

export function listNotifications(userId: string, take = 50) {
  return prisma.notification.findMany({
    where: { userId, archivedAt: null },
    orderBy: { createdAt: "desc" },
    take,
  });
}

export async function markAllRead(userId: string) {
  await prisma.notification.updateMany({
    where: { userId, readAt: null },
    data: { readAt: new Date() },
  });
}

export async function markRead(userId: string, id: string) {
  await prisma.notification.updateMany({
    where: { id, userId, readAt: null },
    data: { readAt: new Date() },
  });
}

/** Dismiss one notification from the bell: archived, never removed (NFR-5.3). */
export async function dismissNotification(userId: string, id: string) {
  await prisma.notification.updateMany({
    where: { id, userId, archivedAt: null },
    data: { archivedAt: new Date(), readAt: new Date() },
  });
}
