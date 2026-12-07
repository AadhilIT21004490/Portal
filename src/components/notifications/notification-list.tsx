import Link from "next/link";
import { Bell } from "lucide-react";
import { formatDateTime } from "@/lib/dates";
import { cn } from "@/lib/cn";
import { Button } from "@/components/ui/button";
import type { Notification } from "@/generated/prisma/client";

/** Notification list shared by both portals (FR-17.1). */
export function NotificationList({
  items,
  markAllRead,
}: {
  items: Notification[];
  markAllRead: () => Promise<void>;
}) {
  const unread = items.filter((n) => !n.readAt).length;
  return (
    <div className="grid gap-3">
      <div className="flex items-center justify-between">
        <p className="text-sm text-muted">{unread ? `${unread} unread` : "All caught up"}</p>
        {unread > 0 && (
          <form action={markAllRead}>
            <Button variant="outline" size="sm" type="submit">
              Mark all as read
            </Button>
          </form>
        )}
      </div>
      {items.length === 0 ? (
        <div className="flex flex-col items-center gap-2 rounded-2xl border border-dashed border-line bg-white px-4 py-12 text-sm text-muted">
          <Bell className="size-6 text-primary-300" aria-hidden />
          No notifications yet.
        </div>
      ) : (
        <ul className="divide-y divide-line overflow-hidden rounded-2xl border border-line bg-white">
          {items.map((n) => {
            const body = (
              <>
                <div className="flex items-start justify-between gap-3">
                  <p className={cn("text-sm", !n.readAt && "font-semibold")}>{n.title}</p>
                  {!n.readAt && (
                    <span
                      className="mt-1.5 size-2 shrink-0 rounded-full bg-accent"
                      aria-label="Unread"
                    />
                  )}
                </div>
                {n.body && <p className="mt-0.5 text-sm text-muted">{n.body}</p>}
                <p className="mt-1 text-xs text-muted">{formatDateTime(n.createdAt)}</p>
              </>
            );
            return (
              <li key={n.id} className={cn(!n.readAt && "bg-accent-50/50")}>
                {n.link ? (
                  <Link href={n.link} className="block px-4 py-3 hover:bg-page">
                    {body}
                  </Link>
                ) : (
                  <div className="px-4 py-3">{body}</div>
                )}
              </li>
            );
          })}
        </ul>
      )}
    </div>
  );
}
