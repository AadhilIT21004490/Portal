"use client";

import * as React from "react";
import Link from "next/link";
import { useRouter } from "next/navigation";
import * as Popover from "@radix-ui/react-popover";
import {
  ArrowLeftRight,
  Bell,
  BellRing,
  CalendarClock,
  CalendarPlus,
  CircleCheck,
  CircleX,
  ClipboardCheck,
  FileText,
  FileUp,
  GraduationCap,
  Megaphone,
  Mic,
  Receipt,
  ShieldAlert,
  UserPlus,
  X,
  type LucideIcon,
} from "lucide-react";
import {
  bellNotificationsAction,
  dismissNotificationAction,
  markNotificationReadAction,
  type BellItem,
} from "@/app/actions/notifications";
import { cn } from "@/lib/cn";

type Tone = "primary" | "accent" | "success" | "warning" | "danger";

const TONES: Record<Tone, string> = {
  primary: "bg-primary-50 text-primary-600",
  accent: "bg-accent-50 text-accent-600",
  success: "bg-success-50 text-success",
  warning: "bg-warning-50 text-warning",
  danger: "bg-danger-50 text-danger",
};

/** Icon and colour per notification type; unknown types fall back to a bell. */
const KINDS: Record<string, [LucideIcon, Tone]> = {
  registration: [UserPlus, "primary"],
  enrolled: [GraduationCap, "primary"],
  payment_upload: [Receipt, "accent"],
  payment_confirmed: [CircleCheck, "success"],
  payment_rejected: [CircleX, "danger"],
  instalment_due: [BellRing, "warning"],
  instalment_overdue: [BellRing, "danger"],
  class_scheduled: [CalendarPlus, "primary"],
  class_rescheduled: [CalendarClock, "warning"],
  notice: [Megaphone, "accent"],
  mock_scheduled: [Mic, "primary"],
  mock_rescheduled: [Mic, "warning"],
  mock_report: [FileText, "success"],
  assessment_submitted: [FileUp, "accent"],
  assessment_marked: [ClipboardCheck, "success"],
  erasure_request: [ShieldAlert, "danger"],
  rate_held: [ArrowLeftRight, "warning"],
  rate_failed: [ArrowLeftRight, "danger"],
};

/**
 * Header bell (FR-17.1). Opens a panel with the latest notifications: open one to
 * mark it read and go to it, dismiss it with ×, or "View all" for the full page.
 */
export function NotificationBell({
  href,
  unread: initialUnread = 0,
}: {
  href: string;
  unread?: number;
}) {
  const router = useRouter();
  const [open, setOpen] = React.useState(false);
  const [unread, setUnread] = React.useState(initialUnread);
  const [items, setItems] = React.useState<BellItem[] | null>(null);
  const [failed, setFailed] = React.useState(false);

  // The server count is fresh after every navigation.
  React.useEffect(() => setUnread(initialUnread), [initialUnread]);

  const load = React.useCallback(async () => {
    try {
      const r = await bellNotificationsAction();
      setItems(r.items);
      setUnread(r.unread);
      setFailed(false);
    } catch {
      setFailed(true);
    }
  }, []);

  function onOpenChange(o: boolean) {
    setOpen(o);
    if (o) void load();
  }

  async function openItem(n: BellItem) {
    setOpen(false);
    if (!n.read) {
      setUnread((u) => Math.max(0, u - 1));
      setItems((list) => list?.map((x) => (x.id === n.id ? { ...x, read: true } : x)) ?? null);
      await markNotificationReadAction(n.id);
    }
    if (n.link) router.push(n.link);
    else router.refresh();
  }

  async function dismiss(n: BellItem) {
    setItems((list) => list?.filter((x) => x.id !== n.id) ?? null);
    if (!n.read) setUnread((u) => Math.max(0, u - 1));
    await dismissNotificationAction(n.id);
    await load();
    router.refresh();
  }

  return (
    <Popover.Root open={open} onOpenChange={onOpenChange}>
      <Popover.Trigger
        className={cn(
          "relative flex size-10 items-center justify-center rounded-full text-primary hover:bg-primary-50",
          open && "bg-primary-50",
        )}
        aria-label={unread ? `Notifications, ${unread} unread` : "Notifications"}
      >
        <Bell className="size-5" aria-hidden />
        {unread > 0 && (
          <span className="absolute top-1 right-1 flex min-w-4 items-center justify-center rounded-full bg-accent px-1 text-[10px] font-bold text-primary-950">
            {unread > 99 ? "99+" : unread}
          </span>
        )}
      </Popover.Trigger>
      <Popover.Portal>
        <Popover.Content
          align="end"
          sideOffset={8}
          collisionPadding={12}
          aria-label="Notifications"
          className="z-50 flex max-h-[min(36rem,calc(100dvh-5rem))] w-[min(23rem,calc(100vw-1.5rem))] flex-col overflow-hidden rounded-2xl border border-line bg-white shadow-xl"
        >
          <div className="flex items-center justify-between gap-3 border-b border-line px-5 py-4">
            <h2 className="text-lg font-semibold text-ink">Notifications</h2>
            {unread > 0 && (
              <span className="rounded-md bg-primary-50 px-2 py-0.5 text-xs font-semibold text-primary">
                {unread} Unread
              </span>
            )}
          </div>

          <div className="min-h-0 flex-1 overflow-y-auto">
            {items === null ? (
              failed ? (
                <p className="px-5 py-10 text-center text-sm text-muted">
                  Could not load notifications.
                </p>
              ) : (
                <BellSkeleton />
              )
            ) : items.length === 0 ? (
              <div className="flex flex-col items-center gap-2 px-5 py-10 text-sm text-muted">
                <span className="flex size-11 items-center justify-center rounded-full bg-primary-50">
                  <Bell className="size-5 text-primary-400" aria-hidden />
                </span>
                You&apos;re all caught up.
              </div>
            ) : (
              <ul className="divide-y divide-line">
                {items.map((n) => (
                  <BellRow key={n.id} n={n} onOpen={openItem} onDismiss={dismiss} />
                ))}
              </ul>
            )}
          </div>

          <div className="border-t border-line p-4">
            <Link
              href={href}
              onClick={() => setOpen(false)}
              className="flex h-11 w-full items-center justify-center rounded-xl bg-primary text-sm font-semibold text-white transition-colors hover:bg-primary-800"
            >
              View all
            </Link>
          </div>
        </Popover.Content>
      </Popover.Portal>
    </Popover.Root>
  );
}

function BellRow({
  n,
  onOpen,
  onDismiss,
}: {
  n: BellItem;
  onOpen: (n: BellItem) => void;
  onDismiss: (n: BellItem) => void;
}) {
  const [Icon, tone] = KINDS[n.type] ?? [Bell, "primary"];
  return (
    <li
      className={cn(
        "group relative flex items-start gap-3 px-5 py-3.5 hover:bg-page",
        !n.read && "bg-primary-50/40",
      )}
    >
      <span
        className={cn(
          "flex size-11 shrink-0 items-center justify-center rounded-full",
          TONES[tone],
        )}
        aria-hidden
      >
        <Icon className="size-5" />
      </span>
      <button
        type="button"
        onClick={() => onOpen(n)}
        className="min-w-0 flex-1 text-left after:absolute after:inset-0 focus-visible:outline-none"
      >
        <span className={cn("block text-sm text-ink", n.read ? "font-medium" : "font-semibold")}>
          {n.title}
          {!n.read && <span className="sr-only"> (unread)</span>}
        </span>
        {n.body && <span className="mt-0.5 line-clamp-2 block text-sm text-muted">{n.body}</span>}
        <span className="mt-1 block text-xs text-muted/80">{n.when}</span>
      </button>
      <button
        type="button"
        onClick={() => onDismiss(n)}
        aria-label={`Dismiss "${n.title}"`}
        className="relative z-10 -mr-1.5 flex size-8 shrink-0 items-center justify-center self-center rounded-full text-muted hover:bg-white hover:text-ink"
      >
        <X className="size-4" aria-hidden />
      </button>
    </li>
  );
}

function BellSkeleton() {
  return (
    <ul className="divide-y divide-line" aria-label="Loading notifications">
      {[0, 1, 2].map((i) => (
        <li key={i} className="flex items-start gap-3 px-5 py-3.5">
          <span className="size-11 shrink-0 animate-pulse rounded-full bg-primary-50" />
          <span className="grid flex-1 gap-2 pt-1">
            <span className="h-3.5 w-3/4 animate-pulse rounded bg-primary-50" />
            <span className="h-3 w-full animate-pulse rounded bg-page" />
          </span>
        </li>
      ))}
    </ul>
  );
}
