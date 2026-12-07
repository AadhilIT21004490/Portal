/**
 * Sign-in lockout (NFR-1.2): 5 failed attempts lock the account for 15 minutes.
 * Pure functions so the rule is unit tested without a database.
 */

export const MAX_FAILED_LOGINS = 5;
export const LOCK_MINUTES = 15;

export function isLocked(lockedUntil: Date | null | undefined, now: Date): boolean {
  return !!lockedUntil && lockedUntil.getTime() > now.getTime();
}

/** State after one more failed attempt. An expired lock starts a fresh count. */
export function afterFailedLogin(
  current: { failedLogins: number; lockedUntil: Date | null },
  now: Date,
): { failedLogins: number; lockedUntil: Date | null; justLocked: boolean } {
  const expired = current.lockedUntil !== null && !isLocked(current.lockedUntil, now);
  const failedLogins = (expired ? 0 : current.failedLogins) + 1;
  if (failedLogins >= MAX_FAILED_LOGINS) {
    return {
      failedLogins,
      lockedUntil: new Date(now.getTime() + LOCK_MINUTES * 60_000),
      justLocked: true,
    };
  }
  return { failedLogins, lockedUntil: null, justLocked: false };
}
