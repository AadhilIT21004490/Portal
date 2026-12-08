import { expect, test } from "@playwright/test";
import {
  archiveUser,
  createTestAdminWith2fa,
  resetSignInRateLimits,
  signInWith2fa,
} from "./helpers";

test.beforeEach(resetSignInRateLimits);

test("sidebar on desktop, drawer on a phone (NFR-4.1)", async ({ page }) => {
  const admin = await createTestAdminWith2fa();
  try {
    await page.setViewportSize({ width: 1280, height: 800 });
    await signInWith2fa(page, admin);
    const side = page.getByRole("navigation", { name: "Admin" });
    await expect(side.getByRole("link", { name: "Dashboard" })).toHaveAttribute(
      "aria-current",
      "page",
    );
    await expect(page.getByRole("button", { name: "Open menu" })).toBeHidden();
    await side.getByRole("link", { name: "Finance" }).click();
    await page.waitForURL(/\/admin\/finance$/);
    await expect(side.getByRole("link", { name: "Finance" })).toHaveAttribute(
      "aria-current",
      "page",
    );

    await page.setViewportSize({ width: 360, height: 740 });
    await expect(side).toBeHidden();
    await page.getByRole("button", { name: "Open menu" }).click();
    const drawer = page.getByRole("dialog", { name: "Menu" });
    await drawer.getByRole("link", { name: "Expenses" }).click();
    await page.waitForURL(/\/admin\/expenses$/);
    await expect(drawer).toBeHidden();
    const width = await page.evaluate(() => document.documentElement.scrollWidth);
    expect(width).toBeLessThanOrEqual(360);
  } finally {
    await archiveUser(admin.id);
  }
});
