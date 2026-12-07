import { describe, expect, it } from "vitest";
import {
  base32Decode,
  base32Encode,
  generateTotpSecret,
  hotp,
  otpauthUri,
  totpAt,
  verifyTotp,
} from "@/server/auth/totp";

// RFC 6238 appendix B: ASCII secret "12345678901234567890", SHA-1, 8 digits.
const RFC_SECRET = base32Encode(Buffer.from("12345678901234567890"));

describe("TOTP (NFR-1.4)", () => {
  it("matches the RFC 6238 SHA-1 test vectors", () => {
    expect(totpAt(RFC_SECRET, 59_000, 8)).toBe("94287082");
    expect(totpAt(RFC_SECRET, 1_111_111_109_000, 8)).toBe("07081804");
    expect(totpAt(RFC_SECRET, 1_234_567_890_000, 8)).toBe("89005924");
    expect(totpAt(RFC_SECRET, 20_000_000_000_000, 8)).toBe("65353130");
  });

  it("matches the RFC 4226 HOTP vectors", () => {
    const s = Buffer.from("12345678901234567890");
    expect(hotp(s, 0)).toBe("755224");
    expect(hotp(s, 9)).toBe("520489");
  });

  it("round-trips base32", () => {
    const buf = Buffer.from([0, 1, 2, 250, 255, 7, 99]);
    expect(base32Decode(base32Encode(buf))).toEqual(buf);
    expect(generateTotpSecret()).toMatch(/^[A-Z2-7]{32}$/);
  });

  it("accepts one step of drift and rejects older codes", () => {
    const secret = generateTotpSecret();
    const now = 1_800_000_000_000;
    expect(verifyTotp(secret, totpAt(secret, now), now)).not.toBeNull();
    expect(verifyTotp(secret, totpAt(secret, now - 30_000), now)).not.toBeNull();
    expect(verifyTotp(secret, totpAt(secret, now - 90_000), now)).toBeNull();
  });

  it("blocks replay of an accepted step", () => {
    const secret = generateTotpSecret();
    const now = 1_800_000_000_000;
    const code = totpAt(secret, now);
    const step = verifyTotp(secret, code, now);
    expect(step).not.toBeNull();
    expect(verifyTotp(secret, code, now, step)).toBeNull();
  });

  it("rejects malformed codes", () => {
    const secret = generateTotpSecret();
    expect(verifyTotp(secret, "12345", Date.now())).toBeNull();
    expect(verifyTotp(secret, "abcdef", Date.now())).toBeNull();
  });

  it("builds an otpauth URI", () => {
    expect(otpauthUri("ABC", "a@b.com")).toBe(
      "otpauth://totp/ACL%20Academy%3Aa%40b.com?secret=ABC&issuer=ACL+Academy&algorithm=SHA1&digits=6&period=30",
    );
  });
});
