/**
 * Access rules (FR-1.3, NFR-1.3), kept pure so they are unit tested.
 * The guards in ./guards.ts load the user and then call these.
 */

export type Role = "admin" | "student";

export interface SessionUserState {
  id: string;
  role: Role;
  active: boolean;
  archivedAt: Date | null;
  sessionVersion: number;
  totpEnabledAt: Date | null;
}

export type AccessDecision = "allow" | "signed_out" | "forbidden" | "needs_2fa";

/** Is the session still good? Deactivated, archived or revoked users are treated as signed out. */
export function sessionIsValid(
  user: SessionUserState | null,
  tokenVersion: number | undefined,
): boolean {
  return !!user && user.active && !user.archivedAt && user.sessionVersion === (tokenVersion ?? -1);
}

/** Admins must have two-factor set up before using the admin portal (NFR-1.4). */
export function decideAdmin(
  user: SessionUserState | null,
  opts: { allowWithout2fa?: boolean } = {},
): AccessDecision {
  if (!user) return "signed_out";
  if (user.role !== "admin") return "forbidden";
  if (!user.totpEnabledAt && !opts.allowWithout2fa) return "needs_2fa";
  return "allow";
}

export function decideStudent(user: SessionUserState | null): AccessDecision {
  if (!user) return "signed_out";
  return user.role === "student" ? "allow" : "forbidden";
}

/**
 * A student may touch a record only if it belongs to them. Admins do not pass
 * here: admin access goes through decideAdmin, so a student route can never
 * be widened by accident.
 */
export function decideOwnStudent(
  user: SessionUserState | null,
  ownerUserId: string | null | undefined,
): AccessDecision {
  const base = decideStudent(user);
  if (base !== "allow") return base;
  return ownerUserId && ownerUserId === user!.id ? "allow" : "forbidden";
}
