/** Client IP from proxy headers (Vercel sets x-forwarded-for). Used for rate limits and the audit log. */
export function ipFromHeaders(h: Headers): string | null {
  const fwd = h.get("x-forwarded-for");
  if (fwd) return fwd.split(",")[0]!.trim() || null;
  return h.get("x-real-ip");
}
