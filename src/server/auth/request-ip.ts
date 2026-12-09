/**
 * Client IP for rate limits and the audit log (NFR-1.6).
 *
 * X-Forwarded-For is "client, proxy1, proxy2": each proxy appends the address
 * it received the request from, so only the right-hand entries can be trusted;
 * anything to their left was sent by the client and can be forged. With
 * `hops` trusted proxies in front of the app (nginx on the VPS = 1; Cloudflare
 * then nginx = 2; Vercel = 1), the client is the `hops`-th entry from the right.
 * Set TRUSTED_PROXY_HOPS to match the deployment.
 */
export function ipFromHeaders(
  h: Headers,
  hops: number = Number(process.env.TRUSTED_PROXY_HOPS ?? 1),
): string | null {
  const fwd = h.get("x-forwarded-for");
  if (fwd) {
    const list = fwd
      .split(",")
      .map((s) => s.trim())
      .filter(Boolean);
    const n = Number.isInteger(hops) && hops > 0 ? hops : 1;
    return list[Math.max(0, list.length - n)] ?? null;
  }
  return h.get("x-real-ip");
}
