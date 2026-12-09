/**
 * CSRF check for Route Handlers (NFR-1.6). Browsers send Origin on every
 * cross-origin request and on same-origin POSTs; a request whose Origin is
 * another site is refused. Requests without Origin (direct navigation,
 * downloads, server-to-server calls) are let through: session cookies are
 * SameSite=Lax, so a cross-site form post never carries them anyway.
 * Server Actions get the same check from Next.js itself.
 */
export function crossSiteOrigin(h: Headers): boolean {
  const origin = h.get("origin");
  if (!origin) return false;
  if (origin === "null") return true;
  let originHost: string;
  try {
    originHost = new URL(origin).host;
  } catch {
    return true;
  }
  const host = (h.get("x-forwarded-host") ?? h.get("host") ?? "").split(",")[0]!.trim();
  return originHost !== host;
}
