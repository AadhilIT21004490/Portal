import { defineConfig, devices } from "@playwright/test";

/** End-to-end tests (B8). Needs a database and storage configured in .env.local. */
export default defineConfig({
  testDir: "tests/e2e",
  timeout: 90_000,
  // Dev server compiles each route on first visit.
  expect: { timeout: 20_000 },
  fullyParallel: false,
  // One worker: tests share one database and its rate-limit counters, which each test resets.
  workers: 1,
  globalTeardown: "./tests/e2e/global-teardown.ts",
  retries: 0,
  reporter: [["list"]],
  use: { baseURL: process.env.E2E_BASE_URL ?? "http://localhost:3100", trace: "retain-on-failure" },
  projects: [{ name: "desktop", use: { ...devices["Desktop Chrome"] } }],
  webServer: process.env.E2E_BASE_URL
    ? undefined
    : {
        command: "npx next dev -p 3100",
        url: "http://localhost:3100/login",
        reuseExistingServer: true,
        timeout: 120_000,
        // Emails go to this file instead of the console, so tests can read sign-in links.
        env: { EMAIL_OUTBOX_DIR: "test-results/outbox" },
      },
});
