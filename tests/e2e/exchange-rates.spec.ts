import { expect, test } from "@playwright/test";
import {
  archiveRateByValue,
  archiveRates,
  archiveUser,
  createTestAdminWith2fa,
  getManualRates,
  gotoStable,
  resetSignInRateLimits,
  restoreManualRates,
  setTestRate,
  signInWith2fa,
} from "./helpers";

test.beforeEach(resetSignInRateLimits);

/** The live service is not called here; its handling is unit tested. */
test("held rates wait for an admin; a typed rate turns the currency manual (FR-14.3)", async ({
  page,
}) => {
  const admin = await createTestAdminWith2fa();
  const manualBefore = await getManualRates();
  const rates: string[] = [];
  try {
    await signInWith2fa(page, admin);
    await restoreManualRates(manualBefore.filter((c) => c !== "BHD"));
    rates.push(await setTestRate("BHD", "700"), await setTestRate("BHD", "770", "held"));
    await gotoStable(page, "/admin/settings/exchange-rates");

    const table = page.getByRole("table", { name: "Current default rates" });
    const row = table.getByRole("row").filter({ hasText: "BHD" });
    await expect(row).toContainText("700.000000");
    await expect(page.getByText("(+10.0%)")).toBeVisible();
    await page.getByRole("button", { name: "Accept the new BHD rate" }).click();
    await expect(page.getByText("New rate accepted")).toBeVisible();
    await expect(row).toContainText("770.000000");

    const mode = row.getByRole("switch", { name: "Update BHD automatically" });
    await expect(mode).toBeChecked();
    await row.getByRole("button", { name: "Update" }).click();
    await page.getByRole("dialog").getByLabel("1 unit = how many LKR").fill("771.123456");
    await page.getByRole("dialog").getByRole("button", { name: /save/i }).click();
    await expect(row).toContainText("771.123456");
    await expect(mode).not.toBeChecked();
    await mode.click();
    await expect(mode).toBeChecked();
  } finally {
    await archiveRates(rates);
    await archiveRateByValue("BHD", "771.123456");
    await restoreManualRates(manualBefore);
    await archiveUser(admin.id);
  }
});

test("the daily job refuses callers without the secret (NFR-1.3)", async ({ request }) => {
  expect((await request.get("/api/cron/exchange-rates")).status()).toBe(401);
  const wrong = await request.get("/api/cron/exchange-rates", {
    headers: { authorization: "Bearer wrong-secret-wrong-secret" },
  });
  expect(wrong.status()).toBe(401);
});
