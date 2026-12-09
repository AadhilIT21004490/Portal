import { expect, test, type Page } from "@playwright/test";
import {
  archiveCourseByCode,
  archiveUser,
  createTestAdminWith2fa,
  createTestCourse,
  createTestEnrolment,
  resetSignInRateLimits,
  setTestPassword,
  signInStudent,
  signInWith2fa,
} from "../e2e/helpers";

/**
 * NFR-2.1: Largest Contentful Paint under 2.5 s on a 4G phone. Uses Lighthouse's
 * mobile throttling (slow 4G: 150 ms RTT, 1.6 Mbps down, 750 kbps up; 4x CPU).
 * Run against a production build: `npm run test:perf` (see package.json).
 */

const LIMIT_MS = 2500;

async function throttle(page: Page) {
  const cdp = await page.context().newCDPSession(page);
  await cdp.send("Network.enable");
  await cdp.send("Network.emulateNetworkConditions", {
    offline: false,
    latency: 150,
    downloadThroughput: (1.6 * 1024 * 1024) / 8,
    uploadThroughput: (750 * 1024) / 8,
  });
  await cdp.send("Emulation.setCPUThrottlingRate", { rate: 4 });
  await cdp.send("Network.setCacheDisabled", { cacheDisabled: true });
}

/** Cold load of one page; LCP from the browser's own entry. */
async function lcp(page: Page, path: string): Promise<{ lcp: number; ttfb: number }> {
  await page.goto(path, { waitUntil: "load" });
  const ttfb = await page.evaluate(
    () =>
      (performance.getEntriesByType("navigation")[0] as PerformanceNavigationTiming).responseStart,
  );
  const value = await page.evaluate(
    () =>
      new Promise<number>((resolve) => {
        let last = 0;
        new PerformanceObserver((list) => {
          for (const e of list.getEntries()) last = e.startTime;
        }).observe({ type: "largest-contentful-paint", buffered: true });
        setTimeout(() => resolve(last), 1500);
      }),
  );
  return { lcp: value, ttfb };
}

test.use({ viewport: { width: 390, height: 844 }, isMobile: true, hasTouch: true });
test.beforeEach(resetSignInRateLimits);

test("LCP under 2.5 s on 4G for the main pages (NFR-2.1)", async ({ page, browser }) => {
  test.setTimeout(240_000);
  const results: Record<string, number> = {};
  const ttfb: Record<string, number> = {};
  const measure = async (p: Page, name: string, path: string) => {
    // A warm-up visit compiles nothing in production but primes server caches.
    await p.goto(path);
    await throttle(p);
    const r = await lcp(p, path);
    results[name] = Math.round(r.lcp);
    ttfb[name] = Math.round(r.ttfb);
  };

  await measure(page, "login", "/login");
  await measure(page, "register", "/register");

  const admin = await createTestAdminWith2fa();
  const course = await createTestCourse();
  try {
    const st = await createTestEnrolment(course.batchId, "LKR", "90000");
    const pw = await setTestPassword(st.userId);
    const sctx = await browser.newContext({
      viewport: { width: 390, height: 844 },
      isMobile: true,
    });
    const sp = await sctx.newPage();
    await signInStudent(sp, st.email, pw);
    await measure(sp, "portal home", "/portal");
    await measure(sp, "portal payments", "/portal/payments");
    await sctx.close();

    const actx = await browser.newContext({
      viewport: { width: 390, height: 844 },
      isMobile: true,
    });
    const ap = await actx.newPage();
    await signInWith2fa(ap, admin);
    await measure(ap, "admin dashboard", "/admin");
    await actx.close();
  } finally {
    await archiveCourseByCode(course.code);
    await archiveUser(admin.id);
  }

  console.table(
    Object.fromEntries(Object.keys(results).map((k) => [k, { lcp: results[k], ttfb: ttfb[k] }])),
  );
  for (const [name, ms] of Object.entries(results)) expect(ms, name).toBeLessThan(LIMIT_MS);
});
