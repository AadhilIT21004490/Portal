import { defineConfig, devices } from "@playwright/test";

/** NFR-2.1 page-speed check. Point E2E_BASE_URL at a production build or staging. */
export default defineConfig({
  testDir: "tests/perf",
  timeout: 240_000,
  workers: 1,
  globalTeardown: "./tests/e2e/global-teardown.ts",
  reporter: [["list"]],
  use: { baseURL: process.env.E2E_BASE_URL ?? "http://localhost:3100" },
  projects: [{ name: "mobile-chrome", use: { ...devices["Pixel 7"] } }],
});
