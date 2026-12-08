import "server-only";

/**
 * Cloudflare Turnstile check for the public registration forms (FR-16.9).
 * Without TURNSTILE_SECRET_KEY the check is skipped (development); rate limits
 * still apply. Production must set both keys (docs/DEPLOYMENT.md).
 */
export function turnstileEnabled(): boolean {
  return !!process.env.TURNSTILE_SECRET_KEY;
}

export async function verifyTurnstile(token: string | null, ip: string | null): Promise<boolean> {
  const secret = process.env.TURNSTILE_SECRET_KEY;
  if (!secret) {
    if (process.env.NODE_ENV === "production")
      console.warn("TURNSTILE_SECRET_KEY is not set: registration CAPTCHA is off");
    return true;
  }
  if (!token) return false;
  const body = new URLSearchParams({ secret, response: token });
  if (ip) body.set("remoteip", ip);
  try {
    const res = await fetch("https://challenges.cloudflare.com/turnstile/v0/siteverify", {
      method: "POST",
      body,
      signal: AbortSignal.timeout(8000),
    });
    const data = (await res.json()) as { success?: boolean };
    return data.success === true;
  } catch {
    return false;
  }
}
