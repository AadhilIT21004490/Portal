import { describe, expect, it } from "vitest";
import { changedFields, toAuditJson } from "@/server/audit/redact";

describe("audit redaction (NFR-7.1)", () => {
  it("removes secrets and serialises dates and decimals", () => {
    const decimalLike = { toJSON: () => "350.123456" };
    const out = toAuditJson({
      email: "a@b.com",
      passwordHash: "$argon2id$...",
      totpSecret: null,
      nested: { tokenHash: "abc" },
      at: new Date("2026-12-07T00:00:00Z"),
      rate: decimalLike,
    });
    expect(out).toEqual({
      email: "a@b.com",
      passwordHash: "[redacted]",
      totpSecret: null,
      nested: { tokenHash: "[redacted]" },
      at: "2026-12-07T00:00:00.000Z",
      rate: "350.123456",
    });
  });

  it("keeps only changed fields and ignores updatedAt", () => {
    expect(
      changedFields(
        { name: "A", phone: "1", updatedAt: "x" },
        { name: "B", phone: "1", updatedAt: "y" },
      ),
    ).toEqual({ before: { name: "A" }, after: { name: "B" } });
  });
});
