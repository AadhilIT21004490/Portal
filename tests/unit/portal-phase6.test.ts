import { describe, expect, it } from "vitest";
import { previewLinks, STUDENT_LINKS } from "@/components/portal/links";
import { canRead, canUpload, ownerRule, readAccess } from "@/server/files-policy";
import { studentPaymentSchema } from "@/server/validation/payments";
import { myContactSchema } from "@/server/validation/portal";

const KEY = "33333333-3333-4333-8333-333333333333";

describe("who reads which file (NFR-1.3, FR-15.2, FR-15.6)", () => {
  it("lets admins read everything without a record check", () => {
    for (const t of ["class_material", "payment_receipt", "notice_attachment", "registration_cv"])
      expect(readAccess("admin", t)).toBe("allow");
  });
  it("lets students read class, syllabus, notice and receipt files only after a record check", () => {
    for (const t of [
      "class_material",
      "syllabus_material",
      "notice_attachment",
      "payment_receipt",
      "student_receipt_draft",
    ]) {
      expect(readAccess("student", t)).toBe("related");
      expect(canRead("student", t)).toBe(false);
    }
  });
  it("never lets students read registration files or unknown types", () => {
    expect(readAccess("student", "registration_receipt")).toBe("deny");
    expect(readAccess("student", "registration_cv")).toBe("deny");
    expect(readAccess("student", "nope")).toBe("deny");
    expect(readAccess("admin", "nope")).toBe("deny");
  });
  it("lets students upload receipt drafts only, as receipts, at most 3", () => {
    expect(canUpload("student", "student_receipt_draft")).toBe(true);
    expect(canUpload("admin", "student_receipt_draft")).toBe(false);
    expect(canUpload("student", "payment_receipt")).toBe(false);
    expect(canUpload("student", "class_material")).toBe(false);
    expect(ownerRule("student_receipt_draft")).toMatchObject({
      kind: "receipt",
      maxFiles: 3,
      owner: "draft",
    });
  });
});

describe("Pay & upload form (FR-15.4)", () => {
  const ok = {
    instalmentNo: "2",
    amount: "45,000",
    currency: "LKR",
    paidOn: "2026-12-01",
    method: "Bank transfer",
    draftKey: KEY,
  };
  it("reads a payment with no rate (ACL sets it on confirming)", () => {
    const r = studentPaymentSchema.parse(ok);
    expect(r).toMatchObject({
      instalmentNo: 2,
      amount: "45000.00",
      currency: "LKR",
      method: "Bank transfer",
    });
    expect("rateToLkr" in r).toBe(false);
  });
  it("allows 'Other / not sure' as no instalment", () => {
    expect(studentPaymentSchema.parse({ ...ok, instalmentNo: "" }).instalmentNo).toBeUndefined();
  });
  it("refuses a missing draft key, a future date, zero or an unknown currency", () => {
    expect(studentPaymentSchema.safeParse({ ...ok, draftKey: "x" }).success).toBe(false);
    expect(studentPaymentSchema.safeParse({ ...ok, paidOn: "2999-01-01" }).success).toBe(false);
    expect(studentPaymentSchema.safeParse({ ...ok, amount: "0" }).success).toBe(false);
    expect(studentPaymentSchema.safeParse({ ...ok, currency: "EUR" }).success).toBe(false);
    expect(studentPaymentSchema.safeParse({ ...ok, method: "" }).success).toBe(false);
  });
});

describe("profile contact form (FR-15.10)", () => {
  it("takes a WhatsApp number with country code and an optional location", () => {
    expect(
      myContactSchema.parse({
        whatsapp: "+94 77 123 4567",
        country: "",
        city: " Kandy ",
        timezone: "",
      }),
    ).toEqual({
      whatsapp: "+94 77 123 4567",
      country: undefined,
      city: "Kandy",
      timezone: undefined,
    });
    expect(
      myContactSchema.parse({ whatsapp: "+971 50 123 4567", timezone: "Asia/Dubai" }).timezone,
    ).toBe("Asia/Dubai");
  });
  it("refuses a number without country code or an unknown zone", () => {
    expect(myContactSchema.safeParse({ whatsapp: "0771234567" }).success).toBe(false);
    expect(
      myContactSchema.safeParse({ whatsapp: "+94 77 123 4567", timezone: "Mars/Base" }).success,
    ).toBe(false);
  });
});

describe("portal links (FR-18.1)", () => {
  it("send students to their pages and to Pay & upload", () => {
    expect(STUDENT_LINKS.tab("home")).toBe("/portal");
    expect(STUDENT_LINKS.tab("payments")).toBe("/portal/payments");
    expect(STUDENT_LINKS.upload?.("e1")).toBe("/portal/payments/upload?enrolment=e1");
  });
  it("keep the admin preview inside the admin and without uploads", () => {
    const l = previewLinks("s1");
    expect(l.tab("home")).toBe("/admin/students/s1/portal");
    expect(l.tab("classes")).toBe("/admin/students/s1/portal?tab=classes");
    expect(l.upload).toBeNull();
  });
});
