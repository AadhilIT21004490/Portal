import type { CurrentUser } from "@/server/auth/guards";
import { unreadCount } from "@/server/services/notifications";
import { NotificationBell } from "./notification-bell";
import { TopBar } from "./top-bar";
import { UserMenu } from "./user-menu";

export async function SignedInBar({ user }: { user: CurrentUser }) {
  const home = user.role === "admin" ? "/admin" : "/portal";
  const unread = await unreadCount(user.id);
  return (
    <TopBar home={home}>
      <NotificationBell href={`${home}/notifications`} unread={unread} />
      <UserMenu name={user.name} role={user.role} />
    </TopBar>
  );
}
