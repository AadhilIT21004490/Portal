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

test("the sidebar shrinks to icons and stays that way (NFR-4.1)", async ({ page }) => {
  const admin = await createTestAdminWith2fa();
  try {
    await page.setViewportSize({ width: 1280, height: 800 });
    await signInWith2fa(page, admin);
    const sidebar = page.locator("aside").filter({
      has: page.getByRole("navigation", { name: "Admin" }),
    });
    const finance = sidebar.getByRole("link", { name: "Finance" });
    await expect(sidebar).toHaveCSS("width", "256px");

    await page.getByRole("button", { name: "Collapse sidebar" }).click();
    await expect(sidebar).toHaveCSS("width", "72px");
    // Icons only, but each link keeps its name for screen readers and as a tooltip.
    await expect(finance).toHaveAttribute("title", "Finance");
    await expect(finance.locator("span")).toHaveCSS("width", "1px");

    await finance.click();
    await page.waitForURL(/\/admin\/finance$/);
    await page.reload();
    await expect(sidebar).toHaveCSS("width", "72px");

    await page.getByRole("button", { name: "Expand sidebar" }).click();
    await expect(sidebar).toHaveCSS("width", "256px");
    await expect(finance).not.toHaveAttribute("title");
  } finally {
    await archiveUser(admin.id);
  }
});

test("the header settings menu opens each settings page (FR-14.1)", async ({ page }) => {
  const admin = await createTestAdminWith2fa();
  try {
    await page.setViewportSize({ width: 1280, height: 800 });
    await signInWith2fa(page, admin);
    for (const [label, path] of [
      ["Exchange settings", "/admin/settings/exchange-rates"],
      ["Email templates", "/admin/settings/email-templates"],
      ["Documents settings", "/admin/settings/documents"],
      ["General settings", "/admin/settings"],
    ] as const) {
      await page.getByRole("button", { name: "Settings menu" }).click();
      await page.getByRole("menuitem", { name: label }).click();
      await page.waitForURL((u) => u.pathname === path);
    }
    for (const width of [600, 360]) {
      await page.setViewportSize({ width, height: 740 });
      const scroll = await page.evaluate(() => document.documentElement.scrollWidth);
      expect(scroll).toBeLessThanOrEqual(width);
    }
  } finally {
    await archiveUser(admin.id);
  }
});
