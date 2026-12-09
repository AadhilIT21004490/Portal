import { describe, expect, it } from "vitest";
import { contentSecurityPolicy, storageOrigins } from "@/config/csp";
import { credentialsSchema } from "@/server/auth/password-policy";
import { ipFromHeaders } from "@/server/auth/request-ip";
import { crossSiteOrigin } from "@/server/http/origin";

const h = (o: Record<string, string>) => new Headers(o);

describe("client IP from proxy headers (NFR-1.6)", () => {
  it("takes the entry the trusted proxy appended, not the forgeable left-most one", () => {
    const fwd = h({ "x-forwarded-for": "6.6.6.6, 203.0.113.9" });
    expect(ipFromHeaders(fwd, 1)).toBe("203.0.113.9");
    expect(ipFromHeaders(fwd, 2)).toBe("6.6.6.6");
  });
  it("handles one entry, too many hops, bad hop values and no header", () => {
    expect(ipFromHeaders(h({ "x-forwarded-for": "203.0.113.9" }), 1)).toBe("203.0.113.9");
    expect(ipFromHeaders(h({ "x-forwarded-for": "203.0.113.9" }), 3)).toBe("203.0.113.9");
    expect(ipFromHeaders(h({ "x-forwarded-for": "1.1.1.1, 2.2.2.2" }), 0)).toBe("2.2.2.2");
    expect(ipFromHeaders(h({ "x-real-ip": "198.51.100.4" }), 1)).toBe("198.51.100.4");
    expect(ipFromHeaders(h({}), 1)).toBeNull();
  });
});

describe("cross-site check for Route Handlers (NFR-1.6)", () => {
  it("lets same-site and Origin-less requests through", () => {
    expect(crossSiteOrigin(h({ host: "portal.acl.lk" }))).toBe(false);
    expect(crossSiteOrigin(h({ host: "portal.acl.lk", origin: "https://portal.acl.lk" }))).toBe(
      false,
    );
    expect(
      crossSiteOrigin(
        h({
          host: "127.0.0.1:3000",
          "x-forwarded-host": "portal.acl.lk",
          origin: "https://portal.acl.lk",
        }),
      ),
    ).toBe(false);
  });
  it("refuses another site, a null origin and garbage", () => {
    expect(crossSiteOrigin(h({ host: "portal.acl.lk", origin: "https://evil.example" }))).toBe(
      true,
    );
    expect(crossSiteOrigin(h({ host: "portal.acl.lk", origin: "null" }))).toBe(true);
    expect(crossSiteOrigin(h({ host: "portal.acl.lk", origin: "not a url" }))).toBe(true);
    expect(
      crossSiteOrigin(h({ host: "portal.acl.lk", origin: "https://portal.acl.lk.evil.example" })),
    ).toBe(true);
  });
});

describe("Content Security Policy (NFR-1.6)", () => {
  it("allows the storage bucket for uploads and Turnstile, and blocks framing", () => {
    const storage = storageOrigins("https://acc.r2.cloudflarestorage.com", "acl-files", "false");
    expect(storage).toEqual([
      "https://acc.r2.cloudflarestorage.com",
      "https://acl-files.acc.r2.cloudflarestorage.com",
    ]);
    const csp = contentSecurityPolicy({ dev: false, storage });
    expect(csp).toContain("connect-src 'self' https://acc.r2.cloudflarestorage.com");
    expect(csp).toContain("frame-src https://challenges.cloudflare.com");
    expect(csp).toContain("frame-ancestors 'none'");
    expect(csp).toContain("object-src 'none'");
    expect(csp).toContain("upgrade-insecure-requests");
    expect(csp).not.toContain("unsafe-eval");
  });
  it("path-style storage needs only the endpoint; dev allows eval and websockets", () => {
    expect(storageOrigins("https://x.storage.supabase.co/storage/v1/s3", "b", "true")).toEqual([
      "https://x.storage.supabase.co",
    ]);
    expect(storageOrigins(undefined, "b", "true")).toEqual([]);
    const dev = contentSecurityPolicy({ dev: true, storage: [] });
    expect(dev).toContain("'unsafe-eval'");
    expect(dev).toContain("ws:");
    expect(dev).not.toContain("upgrade-insecure-requests");
  });
});

describe("sign-in input bounds (NFR-1.6)", () => {
  it("accepts normal input and strips spaces from the code", () => {
    const r = credentialsSchema.parse({
      email: " a@b.lk ",
      password: "secret123",
      code: "123 456",
    });
    expect(r).toEqual({ email: "a@b.lk", password: "secret123", code: "123456" });
  });
  it("refuses oversized or missing fields, so huge passwords are never hashed", () => {
    expect(
      credentialsSchema.safeParse({ email: "a@b.lk", password: "x".repeat(129) }).success,
    ).toBe(false);
    expect(credentialsSchema.safeParse({ email: "a".repeat(255), password: "x" }).success).toBe(
      false,
    );
    expect(credentialsSchema.safeParse({ email: "a@b.lk", password: "" }).success).toBe(false);
    expect(
      credentialsSchema.safeParse({ email: "a@b.lk", password: "x", code: "1".repeat(11) }).success,
    ).toBe(false);
  });
});
