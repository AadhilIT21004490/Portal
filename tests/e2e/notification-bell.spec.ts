import { expect, test } from "@playwright/test";
import {
  addTestNotification,
  archiveUser,
  createTestAdminWith2fa,
  notificationState,
  resetSignInRateLimits,
  signInWith2fa,
} from "./helpers";

test.beforeEach(resetSignInRateLimits);

test("the bell opens a panel to read, dismiss and view all notifications (FR-17.1)", async ({
  page,
}) => {
  const admin = await createTestAdminWith2fa();
  try {
    const paid = await addTestNotification(admin.id, {
      type: "payment_upload",
      title: "Payment uploaded",
      body: "Kamal uploaded a receipt for LKR 45,000.00",
      link: "/admin/payments",
    });
    const reg = await addTestNotification(admin.id, {
      type: "registration",
      title: "New registration",
      body: "Nimali registered for QS Practice B12",
    });

    await signInWith2fa(page, admin);
    const bell = page.getByRole("button", { name: "Notifications, 2 unread" });
    await bell.click();
    const panel = page.getByRole("dialog", { name: "Notifications" });
    await expect(panel).toContainText("2 Unread");
    await expect(panel).toContainText("Kamal uploaded a receipt");
    await expect(panel).toContainText("Nimali registered");

    // Dismiss archives it and lowers the count.
    await panel.getByRole("button", { name: 'Dismiss "New registration"' }).click();
    await expect(panel).not.toContainText("Nimali registered");
    await expect(panel).toContainText("1 Unread");
    await expect.poll(() => notificationState(reg)).toEqual({ read: true, archived: true });

    // Opening one marks it read and follows its link.
    await panel.getByRole("button", { name: /^Payment uploaded/ }).click();
    await page.waitForURL(/\/admin\/payments/);
    await expect.poll(() => notificationState(paid)).toEqual({ read: true, archived: false });
    await expect(page.getByRole("button", { name: "Notifications", exact: true })).toBeVisible();

    // View all goes to the full page.
    await page.getByRole("button", { name: "Notifications", exact: true }).click();
    await page.getByRole("link", { name: "View all" }).click();
    await page.waitForURL(/\/admin\/notifications$/);
  } finally {
    await archiveUser(admin.id);
  }
});
