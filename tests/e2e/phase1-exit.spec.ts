import { expect, type Page, test } from "@playwright/test";
import {
  archiveUser,
  countAudit,
  createTestAdmin,
  nextCode,
  resetSignInRateLimits,
} from "./helpers";

test.beforeEach(resetSignInRateLimits);

/** The form's error message, not Next.js's hidden route announcer (also role=alert). */
const formAlert = (page: Page) => page.locator("main [role=alert], form [role=alert]").first();

/**
 * Phase 1 exit check (docs/SPEC.md B6): an admin signs in with 2FA, uploads a
 * file and sees the change in the audit log. Also covers the 2FA enrolment gate
 * (NFR-1.4) and that a wrong code is refused.
 */
test("admin enrols 2FA, signs in with it, uploads a file and sees it in the audit log", async ({
  page,
}) => {
  const admin = await createTestAdmin();
  try {
    // 1. First sign-in: password only, then the portal forces 2FA set-up.
    await page.goto("/login");
    await page.getByLabel("Email").fill(admin.email);
    await page.getByLabel("Password").fill(admin.password);
    await page.getByRole("button", { name: "Sign in" }).click();
    await expect(page).toHaveURL(/\/account\/two-factor/);

    // 2. Enrol with the key shown on the page.
    const key = (await page.locator("p.font-mono").innerText()).replace(/\s/g, "");
    await page.getByLabel("6-digit code from the app").fill(nextCode(key));
    await page.getByRole("button", { name: "Turn on two-factor sign-in" }).click();
    await expect(page).toHaveURL(/\/admin$/);

    // 3. Sign out, then sign in again: password, then a wrong code, then the right code.
    await page.getByRole("button", { name: /account menu/i }).click();
    await page.getByRole("menuitem", { name: "Sign out" }).click();
    await expect(page).toHaveURL(/\/login/);
    await page.getByLabel("Email").fill(admin.email);
    await page.getByLabel("Password").fill(admin.password);
    await page.getByRole("button", { name: "Sign in" }).click();
    const codeBox = page.getByLabel("Authentication code");
    await expect(codeBox).toBeVisible();
    await codeBox.fill("000000");
    await page.getByRole("button", { name: "Verify and sign in" }).click();
    await expect(formAlert(page)).toContainText("That code is not right");
    await page.getByLabel("Authentication code").fill(nextCode(key, 1));
    await page.getByRole("button", { name: "Verify and sign in" }).click();
    await expect(page).toHaveURL(/\/admin$/);

    // 4. Upload the policy document.
    await page.goto("/admin/settings/documents");
    await page.locator('input[type="file"]').setInputFiles({
      name: "e2e-refund-policy.pdf",
      mimeType: "application/pdf",
      buffer: Buffer.from("%PDF-1.4\n% e2e test file\n%%EOF\n"),
    });
    await expect(page.getByText("Policy document updated")).toBeVisible({ timeout: 30_000 });

    // 5. The audit log shows the file and the setting change by this admin.
    await page.goto("/admin/audit?entity=File");
    await expect(page.getByRole("cell", { name: admin.name }).first()).toBeVisible();
    await page.goto("/admin/audit?entity=Setting");
    await expect(page.getByRole("cell", { name: admin.name }).first()).toBeVisible();

    const signIns = await countAudit(admin.id, "sign_in");
    expect(signIns).toBeGreaterThanOrEqual(2);
  } finally {
    await archiveUser(admin.id);
  }
});

test("five wrong passwords lock the account (NFR-1.2)", async ({ page }) => {
  const admin = await createTestAdmin();
  try {
    for (let i = 0; i < 5; i++) {
      await page.goto("/login");
      await page.getByLabel("Email").fill(admin.email);
      await page.getByLabel("Password").fill("wrong-password");
      await page.getByRole("button", { name: "Sign in" }).click();
      await expect(formAlert(page)).toBeVisible();
    }
    await expect(formAlert(page)).toContainText("locked for 15 minutes");
    // The right password is refused while locked.
    await page.getByLabel("Email").fill(admin.email);
    await page.getByLabel("Password").fill(admin.password);
    await page.getByRole("button", { name: "Sign in" }).click();
    await expect(formAlert(page)).toContainText("locked");
  } finally {
    await archiveUser(admin.id);
  }
});

test("signed-out visitors cannot reach admin pages or file downloads (NFR-1.3)", async ({
  page,
  request,
}) => {
  await page.goto("/admin/users");
  await expect(page).toHaveURL(/\/login/);
  const res = await request.get("/api/files/00000000-0000-0000-0000-000000000000", {
    maxRedirects: 0,
  });
  expect(res.status()).toBe(401);
  const presign = await request.post("/api/uploads/presign", {
    data: { ownerType: "policy_document", name: "x.pdf", size: 10 },
  });
  expect(presign.status()).toBe(401);
});
