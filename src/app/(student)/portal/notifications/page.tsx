import { revalidatePath } from "next/cache";
import { PageHeader } from "@/components/layout/page-header";
import { NotificationList } from "@/components/notifications/notification-list";
import { requireStudent } from "@/server/auth/guards";
import { listNotifications, markAllRead } from "@/server/services/notifications";

export const metadata = { title: "Notifications" };

export default async function NotificationsPage() {
  const { user } = await requireStudent();
  const items = await listNotifications(user.id);
  async function markAll() {
    "use server";
    const ctx = await requireStudent();
    await markAllRead(ctx.user.id);
    revalidatePath("/", "layout");
  }
  return (
    <>
      <PageHeader title="Notifications" />
      <NotificationList items={items} markAllRead={markAll} />
    </>
  );
}
