import "server-only";
import { headers } from "next/headers";
import { notFound, redirect } from "next/navigation";
import { NextResponse } from "next/server";
import { cache } from "react";
import { dbAs, prisma, type Db } from "@/server/db";
import {
  decideAdmin,
  decideOwnStudent,
  decideStudent,
  sessionIsValid,
  type AccessDecision,
  type SessionUserState,
} from "./access";
import { auth } from "./index";
import { crossSiteOrigin } from "@/server/http/origin";
import { ipFromHeaders } from "./request-ip";

/**
 * The one permission helper (B3). Every Server Action, Route Handler and
 * protected page starts with one of these. They return a context whose `db`
 * writes audit entries as this user.
 */

export interface CurrentUser {
  id: string;
  email: string;
  name: string;
  phone: string | null;
  role: "admin" | "student";
  totpEnabled: boolean;
}

export interface RequestContext {
  user: CurrentUser;
  ip: string | null;
  db: Db;
}

interface Resolved {
  user: CurrentUser;
  state: SessionUserState;
}

/** Signed-in user with a still-valid session, or null. Cached per request. */
const resolveSession = cache(async (): Promise<Resolved | null> => {
  const session = await auth();
  if (!session?.user?.id) return null;
  const row = await prisma.user.findUnique({ where: { id: session.user.id } });
  if (!row || !sessionIsValid(row, session.sv)) return null;
  return {
    user: {
      id: row.id,
      email: row.email,
      name: row.name,
      phone: row.phone,
      role: row.role,
      totpEnabled: !!row.totpEnabledAt,
    },
    state: row,
  };
});

export async function getCurrentUser(): Promise<CurrentUser | null> {
  return (await resolveSession())?.user ?? null;
}

async function contextFor(user: CurrentUser): Promise<RequestContext> {
  const ip = ipFromHeaders(await headers());
  return { user, ip, db: dbAs({ userId: user.id, ip }) };
}

function deny(decision: AccessDecision, role?: string): never {
  if (decision === "signed_out") redirect("/login");
  if (decision === "needs_2fa") redirect("/account/two-factor");
  redirect(role === "admin" ? "/admin" : role === "student" ? "/portal" : "/login");
}

/** Any signed-in user (account pages). */
export async function requireUser(): Promise<RequestContext> {
  const s = await resolveSession();
  if (!s) redirect("/login");
  return contextFor(s.user);
}

/** Admin pages and actions. Admins without 2FA are sent to set it up (NFR-1.4). */
export async function requireAdmin(
  opts: { allowWithout2fa?: boolean } = {},
): Promise<RequestContext> {
  const s = await resolveSession();
  const decision = decideAdmin(s?.state ?? null, opts);
  if (decision !== "allow") deny(decision, s?.user.role);
  return contextFor(s!.user);
}

/** Student pages and actions. */
export async function requireStudent(): Promise<RequestContext> {
  const s = await resolveSession();
  const decision = decideStudent(s?.state ?? null);
  if (decision !== "allow") deny(decision, s?.user.role);
  return contextFor(s!.user);
}

/**
 * A student acting on a record that belongs to `ownerUserId`. Pages get a 404
 * so a student cannot learn that another student's record exists.
 */
export async function requireOwnStudent(
  ownerUserId: string | null | undefined,
): Promise<RequestContext> {
  const s = await resolveSession();
  const decision = decideOwnStudent(s?.state ?? null, ownerUserId);
  if (decision === "forbidden" && s?.user.role === "student") notFound();
  if (decision !== "allow") deny(decision, s?.user.role);
  return contextFor(s!.user);
}

/** Route Handler variant: returns JSON 401/403 instead of redirecting. */
export async function apiGuard(
  rule: "admin" | "student" | "user",
): Promise<RequestContext | NextResponse> {
  if (crossSiteOrigin(await headers()))
    return NextResponse.json({ error: "Cross-site request refused" }, { status: 403 });
  const s = await resolveSession();
  if (!s) return NextResponse.json({ error: "Not signed in" }, { status: 401 });
  const decision =
    rule === "admin" ? decideAdmin(s.state) : rule === "student" ? decideStudent(s.state) : "allow";
  if (decision !== "allow") return NextResponse.json({ error: "Forbidden" }, { status: 403 });
  return contextFor(s.user);
}
