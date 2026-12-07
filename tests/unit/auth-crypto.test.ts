import { randomBytes } from "node:crypto";
import { describe, expect, it } from "vitest";
import { decryptSecret, encryptSecret, hashToken, randomToken } from "@/server/auth/crypto";

const KEY = randomBytes(32).toString("base64");

describe("auth crypto", () => {
  it("round-trips an encrypted secret with a fresh IV each time", () => {
    const a = encryptSecret("JBSWY3DPEHPK3PXP", KEY);
    const b = encryptSecret("JBSWY3DPEHPK3PXP", KEY);
    expect(a).not.toBe(b);
    expect(decryptSecret(a, KEY)).toBe("JBSWY3DPEHPK3PXP");
  });

  it("detects tampering and the wrong key", () => {
    const sealed = encryptSecret("secret", KEY);
    const raw = Buffer.from(sealed.slice(3), "base64");
    raw[raw.length - 1]! ^= 1;
    expect(() => decryptSecret(`v1:${raw.toString("base64")}`, KEY)).toThrow();
    expect(() => decryptSecret(sealed, randomBytes(32).toString("base64"))).toThrow();
  });

  it("rejects a key that is not 32 bytes", () => {
    expect(() => encryptSecret("x", Buffer.alloc(16).toString("base64"))).toThrow(/32 bytes/);
  });

  it("hashes tokens deterministically and makes long random tokens", () => {
    expect(hashToken("abc")).toBe(hashToken("abc"));
    expect(hashToken("abc")).toHaveLength(64);
    expect(randomToken()).toMatch(/^[A-Za-z0-9_-]{43}$/);
  });
});
