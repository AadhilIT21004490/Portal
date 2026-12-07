import { describe, expect, it } from "vitest";
import { afterFailedLogin, isLocked } from "@/server/auth/lockout";

const now = new Date("2026-12-07T10:00:00Z");

describe("sign-in lockout (NFR-1.2)", () => {
  it("locks for 15 minutes on the 5th failure", () => {
    let state = { failedLogins: 0, lockedUntil: null as Date | null };
    for (let i = 1; i <= 4; i++) {
      const next = afterFailedLogin(state, now);
      expect(next.justLocked).toBe(false);
      state = next;
    }
    const fifth = afterFailedLogin(state, now);
    expect(fifth.justLocked).toBe(true);
    expect(fifth.lockedUntil?.toISOString()).toBe("2026-12-07T10:15:00.000Z");
  });

  it("knows when a lock is active", () => {
    expect(isLocked(new Date("2026-12-07T10:14:59Z"), now)).toBe(true);
    expect(isLocked(new Date("2026-12-07T09:59:59Z"), now)).toBe(false);
    expect(isLocked(null, now)).toBe(false);
  });

  it("starts a fresh count after a lock expires", () => {
    const next = afterFailedLogin(
      { failedLogins: 5, lockedUntil: new Date("2026-12-07T09:00:00Z") },
      now,
    );
    expect(next.failedLogins).toBe(1);
    expect(next.lockedUntil).toBeNull();
  });
});
