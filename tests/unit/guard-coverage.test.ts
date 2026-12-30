import { readdirSync, readFileSync, statSync } from "node:fs";
import { join, relative, sep } from "node:path";
import ts from "typescript";
import { describe, expect, it } from "vitest";

/**
 * NFR-1.3 / NFR-1.6: every Server Action and Route Handler checks who is calling
 * before it does anything else. This test parses the source, so a new action
 * without a guard fails CI.
 */

const ROOT = join(__dirname, "..", "..", "src", "app");
const GUARDS = /^(requireAdmin|requireStudent|requireUser|requireOwnStudent|apiGuard)$/;

/** Public entry points and the checks that stand in for a session guard. */
const PUBLIC_ACTIONS: Record<string, string> = {
  "(auth)/actions.ts:loginAction": "sign-in: rate limit, lockout, 2FA",
  "(auth)/actions.ts:forgotPasswordAction": "rate limited per IP and email; same reply either way",
  "(auth)/actions.ts:setPasswordAction": "single-use hashed token",
  "(public)/register/actions.ts:submitRegistrationAction":
    "Turnstile, rate limit, open-batch check",
  "actions/session.ts:signOutAction": "signs out whoever is signed in",
};
const PUBLIC_ROUTES: Record<string, string> = {
  "api/auth/[...nextauth]/route.ts": "Auth.js",
  "api/cron/reminders/route.ts": "Bearer CRON_SECRET",
  "api/cron/exchange-rates/route.ts": "Bearer CRON_SECRET",
  "api/register/policy/route.ts": "public upload rules",
  "api/register/uploads/presign/route.ts": "rate limit, draft key",
  "api/register/uploads/complete/route.ts": "rate limit, draft key",
  "api/register/uploads/discard/route.ts": "draft key",
};

function files(dir: string): string[] {
  return readdirSync(dir).flatMap((name) => {
    const p = join(dir, name);
    return statSync(p).isDirectory() ? files(p) : /\.tsx?$/.test(name) ? [p] : [];
  });
}

const rel = (p: string) => relative(ROOT, p).split(sep).join("/");

/** The name of the first awaited call in a function body, if any. */
function firstGuard(body: ts.Block | undefined): string | null {
  const first = body?.statements[0];
  if (!first) return null;
  let found: string | null = null;
  const visit = (n: ts.Node) => {
    if (found) return;
    if (ts.isCallExpression(n) && ts.isIdentifier(n.expression)) {
      found = n.expression.text;
      return;
    }
    ts.forEachChild(n, visit);
  };
  visit(first);
  return found;
}

interface Fn {
  name: string;
  body: ts.Block | undefined;
}

function exportedFunctions(sf: ts.SourceFile): Fn[] {
  const out: Fn[] = [];
  for (const s of sf.statements) {
    const exported = ts
      .getModifiers(s as ts.HasModifiers)
      ?.some((m) => m.kind === ts.SyntaxKind.ExportKeyword);
    if (!exported) continue;
    if (ts.isFunctionDeclaration(s) && s.name) out.push({ name: s.name.text, body: s.body });
    if (ts.isVariableStatement(s))
      for (const d of s.declarationList.declarations) {
        const init = d.initializer;
        if (
          init &&
          (ts.isArrowFunction(init) || ts.isFunctionExpression(init)) &&
          ts.isIdentifier(d.name)
        )
          out.push({ name: d.name.text, body: ts.isBlock(init.body) ? init.body : undefined });
      }
  }
  return out;
}

/** Functions marked "use server" inside a component (inline actions). */
function inlineActions(sf: ts.SourceFile): Fn[] {
  const out: Fn[] = [];
  const visit = (n: ts.Node) => {
    if (
      (ts.isFunctionDeclaration(n) || ts.isFunctionExpression(n) || ts.isArrowFunction(n)) &&
      n.body &&
      ts.isBlock(n.body)
    ) {
      const first = n.body.statements[0];
      if (
        first &&
        ts.isExpressionStatement(first) &&
        ts.isStringLiteral(first.expression) &&
        first.expression.text === "use server"
      ) {
        const name = ts.isFunctionDeclaration(n) && n.name ? n.name.text : "(inline)";
        out.push({ name, body: ts.factory.createBlock(n.body.statements.slice(1)) });
      }
    }
    ts.forEachChild(n, visit);
  };
  visit(sf);
  return out;
}

const all = files(ROOT).map((p) => {
  const text = readFileSync(p, "utf8");
  return { path: rel(p), text, sf: ts.createSourceFile(p, text, ts.ScriptTarget.Latest, true) };
});

describe("guard coverage (NFR-1.3)", () => {
  it("every exported Server Action starts with a guard", () => {
    const missing: string[] = [];
    let checked = 0;
    for (const f of all.filter((f) => /^\s*["']use server["']/.test(f.text))) {
      for (const fn of exportedFunctions(f.sf)) {
        checked++;
        const key = `${f.path}:${fn.name}`;
        if (PUBLIC_ACTIONS[key]) continue;
        const g = firstGuard(fn.body);
        if (!g || !GUARDS.test(g)) missing.push(`${key} (first call: ${g ?? "none"})`);
      }
    }
    expect(checked).toBeGreaterThan(50);
    expect(missing).toEqual([]);
  });

  it("every inline Server Action starts with a guard", () => {
    const missing: string[] = [];
    for (const f of all)
      for (const fn of inlineActions(f.sf)) {
        const g = firstGuard(fn.body);
        if (!g || !GUARDS.test(g)) missing.push(`${f.path}:${fn.name}`);
      }
    expect(missing).toEqual([]);
  });

  it("every Route Handler starts with apiGuard unless it is a listed public route", () => {
    const missing: string[] = [];
    for (const f of all.filter((f) => f.path.endsWith("route.ts"))) {
      if (PUBLIC_ROUTES[f.path]) continue;
      for (const fn of exportedFunctions(f.sf)) {
        if (!/^(GET|POST|PUT|PATCH|DELETE)$/.test(fn.name)) continue;
        const g = firstGuard(fn.body);
        if (g !== "apiGuard") missing.push(`${f.path}:${fn.name} (first call: ${g ?? "none"})`);
      }
    }
    expect(missing).toEqual([]);
  });

  it("public entries in the allow-lists still exist", () => {
    for (const key of Object.keys(PUBLIC_ACTIONS)) {
      const [path, name] = key.split(":");
      const f = all.find((x) => x.path === path);
      expect(f && exportedFunctions(f.sf).some((fn) => fn.name === name), key).toBe(true);
    }
    for (const path of Object.keys(PUBLIC_ROUTES))
      expect(
        all.some((x) => x.path === path),
        path,
      ).toBe(true);
  });
});
