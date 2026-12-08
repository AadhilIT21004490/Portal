"use server";

import { z } from "zod";
import { formatDateTime } from "@/lib/dates";
import { requireUser } from "@/server/auth/guards";
import {
  dismissNotification,
  listNotifications,
  markRead,
  unreadCount,
} from "@/server/services/notifications";

/** The bell panel's data and actions (FR-17.1). Each acts only on the caller's own rows. */

export interface BellItem {
  id: string;
  type: string;
  title: string;
  body: string | null;
  link: string | null;
  read: boolean;
  when: string;
}

const BELL_SIZE = 6;
const id = z.string().uuid();

export async function bellNotificationsAction(): Promise<{ unread: number; items: BellItem[] }> {
  const { user } = await requireUser();
  const [unread, rows] = await Promise.all([
    unreadCount(user.id),
    listNotifications(user.id, BELL_SIZE),
  ]);
  return {
    unread,
    items: rows.map((n) => ({
      id: n.id,
      type: n.type,
      title: n.title,
      body: n.body,
      link: n.link,
      read: n.readAt !== null,
      when: formatDateTime(n.createdAt),
    })),
  };
}

export async function markNotificationReadAction(notificationId: string) {
  const { user } = await requireUser();
  if (!id.safeParse(notificationId).success) return;
  await markRead(user.id, notificationId);
}

export async function dismissNotificationAction(notificationId: string) {
  const { user } = await requireUser();
  if (!id.safeParse(notificationId).success) return;
  await dismissNotification(user.id, notificationId);
}
