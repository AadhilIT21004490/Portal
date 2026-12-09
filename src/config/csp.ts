/**
 * Content Security Policy (NFR-1.6). Plain module: next.config.ts imports it.
 *
 * Next.js inlines small scripts, so script-src needs 'unsafe-inline' without a
 * per-request nonce; the policy still blocks scripts from any other site,
 * plugins, framing and form posts elsewhere. React escapes all output and the
 * app has no dangerouslySetInnerHTML.
 */
export function storageOrigins(endpoint?: string, bucket?: string, pathStyle?: string): string[] {
  if (!endpoint) return [];
  try {
    const u = new URL(endpoint);
    const out = [u.origin];
    if (bucket && pathStyle !== "true") out.push(`${u.protocol}//${bucket}.${u.host}`);
    return out;
  } catch {
    return [];
  }
}

export function contentSecurityPolicy(opts: { dev: boolean; storage: string[] }): string {
  const storage = opts.storage.join(" ");
  const turnstile = "https://challenges.cloudflare.com";
  const sentry = "https://*.sentry.io";
  const directives = [
    "default-src 'self'",
    `script-src 'self' 'unsafe-inline' ${turnstile}${opts.dev ? " 'unsafe-eval'" : ""}`,
    "style-src 'self' 'unsafe-inline'",
    `img-src 'self' data: blob: ${storage}`,
    "font-src 'self'",
    `connect-src 'self' ${storage} ${sentry}${opts.dev ? " ws:" : ""}`,
    `frame-src ${turnstile}`,
    "worker-src 'self' blob:",
    "frame-ancestors 'none'",
    "object-src 'none'",
    "base-uri 'self'",
    "form-action 'self'",
    ...(opts.dev ? [] : ["upgrade-insecure-requests"]),
  ];
  return directives.map((d) => d.replace(/\s+/g, " ").trim()).join("; ");
}
