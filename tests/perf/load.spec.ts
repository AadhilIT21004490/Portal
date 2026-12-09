import { expect, test } from "@playwright/test";
import {
  archiveCourseByCode,
  createTestCourse,
  createTestEnrolment,
  resetSignInRateLimits,
  setTestPassword,
  signInStudent,
} from "../e2e/helpers";

/**
 * NFR-2.2: 95% of responses under 500 ms at 100 concurrent users.
 *
 * Signs in one test student, then runs LOAD_USERS virtual users (default 100)
 * for LOAD_SECONDS (default 30), each requesting public and signed-in pages in
 * a loop with no think time. Reports p50/p95 per path. The 500 ms limit is
 * asserted only with LOAD_ASSERT=1, because it means something only where the
 * app runs close to its database (staging or the VPS), not on a laptop.
 *
 *   E2E_BASE_URL=https://staging.example LOAD_ASSERT=1 npm run test:load
 */

const USERS = Number(process.env.LOAD_USERS ?? 100);
const SECONDS = Number(process.env.LOAD_SECONDS ?? 30);
const PATHS = [
  { path: "/login", auth: false },
  { path: "/register", auth: false },
  { path: "/api/register/policy", auth: false },
  { path: "/portal", auth: true },
  { path: "/portal/payments", auth: true },
  { path: "/portal/classes", auth: true },
  { path: "/portal/notices", auth: true },
];

function pct(sorted: number[], p: number) {
  if (!sorted.length) return 0;
  return sorted[Math.min(sorted.length - 1, Math.floor((p / 100) * sorted.length))]!;
}

test("p95 under 500 ms at 100 concurrent users (NFR-2.2)", async ({ page, baseURL }) => {
  test.setTimeout((SECONDS + 120) * 1000);
  await resetSignInRateLimits();
  const course = await createTestCourse();
  try {
    const st = await createTestEnrolment(course.batchId, "LKR", "90000");
    const pw = await setTestPassword(st.userId);
    await signInStudent(page, st.email, pw);
    const cookie = (await page.context().cookies()).map((c) => `${c.name}=${c.value}`).join("; ");

    const times = new Map<string, number[]>(PATHS.map((p) => [p.path, []]));
    let errors = 0;
    const end = Date.now() + SECONDS * 1000;
    const user = async (n: number) => {
      let i = n;
      while (Date.now() < end) {
        const p = PATHS[i++ % PATHS.length]!;
        const t0 = performance.now();
        try {
          const res = await fetch(new URL(p.path, baseURL), {
            headers: p.auth ? { cookie } : {},
            redirect: "manual",
          });
          await res.arrayBuffer();
          if (res.status >= 400 || (p.auth && res.status >= 300)) errors++;
        } catch {
          errors++;
        }
        times.get(p.path)!.push(performance.now() - t0);
      }
    };
    await Promise.all(Array.from({ length: USERS }, (_, n) => user(n)));

    const all = [...times.values()].flat().sort((a, b) => a - b);
    const table = Object.fromEntries(
      [...times].map(([path, t]) => {
        const s = t.sort((a, b) => a - b);
        return [
          path,
          { requests: s.length, p50: Math.round(pct(s, 50)), p95: Math.round(pct(s, 95)) },
        ];
      }),
    );
    console.log(`${USERS} users for ${SECONDS}s against ${baseURL}`);
    console.table(table);
    console.log(
      `all: ${all.length} requests, ${(all.length / SECONDS).toFixed(1)}/s, p50 ${Math.round(pct(all, 50))} ms, p95 ${Math.round(pct(all, 95))} ms, errors ${errors}`,
    );
    expect(errors).toBe(0);
    if (process.env.LOAD_ASSERT === "1") expect(pct(all, 95)).toBeLessThan(500);
  } finally {
    await archiveCourseByCode(course.code);
  }
});
