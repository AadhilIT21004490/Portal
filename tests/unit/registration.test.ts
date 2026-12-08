import { describe, expect, it } from "vitest";
import {
  registrationSchemas,
  slugify,
  step1Schema,
  step4Schema,
  step5Schema,
  whatsappSchema,
} from "@/lib/registration";

describe("registration form validation (FR-16.3 to FR-16.7)", () => {
  it("accepts WhatsApp numbers with a country code only", () => {
    expect(whatsappSchema.safeParse("+94 77 123 4567").success).toBe(true);
    expect(whatsappSchema.safeParse("+971-50-123-4567").success).toBe(true);
    expect(whatsappSchema.safeParse("0771234567").success).toBe(false);
    expect(whatsappSchema.safeParse("+94").success).toBe(false);
  });

  it("lower-cases and checks the email", () => {
    const r = step1Schema.safeParse({
      fullName: "Nimal Perera",
      email: " Nimal@Example.COM ",
      whatsapp: "+94 77 123 4567",
      country: "Sri Lanka",
      city: "Colombo",
    });
    expect(r.success && r.data.email).toBe("nimal@example.com");
    expect(step1Schema.safeParse({ ...r.data, email: "nope" }).success).toBe(false);
  });

  it("reads the amount paid as money and refuses zero or future payment dates", () => {
    const base = {
      plan: "2",
      amountPaid: "42,500",
      currency: "LKR",
      paymentDate: "2026-12-01",
      paymentMethod: "Bank transfer",
      bankName: "BOC",
    };
    const ok = step4Schema.safeParse(base);
    expect(ok.success && ok.data.amountPaid).toBe("42500.00");
    expect(step4Schema.safeParse({ ...base, amountPaid: "0" }).success).toBe(false);
    expect(step4Schema.safeParse({ ...base, paymentDate: "2099-01-01" }).success).toBe(false);
  });

  it("needs every declaration ticked; opt-ins are optional", () => {
    const all = { detailsCorrect: "on", termsAccepted: "on", dataConsent: "on" };
    const r = step5Schema.safeParse(all);
    expect(r.success && r.data.whatsappOptIn).toBe(false);
    expect(step5Schema.safeParse({ ...all, termsAccepted: undefined }).success).toBe(false);
  });

  it("asks Mock Interview applicants for role, experience and time zone", () => {
    const work = { workStatus: "working", highestQualification: "BSc", heardFrom: "Facebook" };
    const [, , classStep3] = registrationSchemas("class");
    const [, , mockStep3] = registrationSchemas("mock");
    expect(classStep3.safeParse(work).success).toBe(true);
    expect(mockStep3.safeParse(work).success).toBe(false);
    expect(
      mockStep3.safeParse({
        ...work,
        targetRole: "APC",
        experienceYears: "4",
        timezone: "Asia/Dubai",
      }).success,
    ).toBe(true);
  });
});

describe("registration URLs", () => {
  it("slugify makes stable path segments", () => {
    expect(slugify("QSP")).toBe("qsp");
    expect(slugify("Nov 2026 APC")).toBe("nov-2026-apc");
    expect(slugify("  B12 / Weekend ")).toBe("b12-weekend");
  });
});
