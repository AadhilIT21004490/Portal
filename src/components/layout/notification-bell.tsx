import Link from "next/link";
import { Bell } from "lucide-react";

/** In-app notification bell (FR-17.1). The unread count is wired up in Phase 1. */
export function NotificationBell({ href, unread = 0 }: { href: string; unread?: number }) {
  return (
    <Link
      href={href}
      className="relative flex size-10 items-center justify-center rounded-full text-primary hover:bg-primary-50"
      aria-label={unread ? `Notifications, ${unread} unread` : "Notifications"}
    >
      <Bell className="size-5" aria-hidden />
      {unread > 0 && (
        <span className="absolute top-1 right-1 flex min-w-4 items-center justify-center rounded-full bg-accent px-1 text-[10px] font-bold text-primary-950">
          {unread > 99 ? "99+" : unread}
        </span>
      )}
    </Link>
  );
}
