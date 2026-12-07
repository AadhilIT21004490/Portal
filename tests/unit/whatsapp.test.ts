import { describe, expect, it } from "vitest";
import { normaliseWhatsAppNumber, whatsappLink } from "@/lib/whatsapp";

describe("whatsapp (FR-17.3)", () => {
  it("strips formatting", () => {
    expect(normaliseWhatsAppNumber("+94 76 313 6718")).toBe("94763136718");
    expect(normaliseWhatsAppNumber("00966 50 123 4567")).toBe("966501234567");
  });

  it("treats a leading single 0 as Sri Lanka", () => {
    expect(normaliseWhatsAppNumber("076 313 6718")).toBe("94763136718");
  });

  it("prefills an encoded message", () => {
    expect(whatsappLink("+94763136718", "Hi & welcome")).toBe(
      "https://wa.me/94763136718?text=Hi%20%26%20welcome",
    );
  });
});
