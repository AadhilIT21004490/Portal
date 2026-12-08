import { describe, expect, it } from "vitest";
import { canRead, canUpload, ownerRule, storageKeyFor } from "@/server/files-policy";

describe("file access policy (NFR-1.3, NFR-1.5)", () => {
  it("only admins upload policy documents", () => {
    expect(canUpload("admin", "policy_document")).toBe(true);
    expect(canUpload("student", "policy_document")).toBe(false);
  });

  it("refuses unknown owner types, including prototype keys", () => {
    expect(ownerRule("constructor")).toBeNull();
    expect(ownerRule("__proto__")).toBeNull();
    expect(canUpload("admin", "anything")).toBe(false);
    expect(canRead("admin", "anything")).toBe(false);
  });

  it("builds safe, unique storage keys", () => {
    const key = storageKeyFor(
      "policy_document",
      "f1",
      "../../Refund policy (v2).pdf",
      new Date("2026-12-07T00:00:00Z"),
    );
    expect(key).toBe("policy_document/2026/f1/.._.._Refund_policy_v2_.pdf");
    expect(key).not.toContain("/../");
  });
});

describe("syllabus materials (FR-5.2)", () => {
  it("are admin-only and need an owner record", () => {
    const rule = ownerRule("syllabus_material");
    expect(rule).toMatchObject({ maxFiles: 10, owner: "required", kind: "material" });
    expect(canUpload("student", "syllabus_material")).toBe(false);
    expect(canRead("student", "syllabus_material")).toBe(false);
  });
});

describe("applicant uploads (FR-16.6, FR-12.3)", () => {
  it("only registration files take uploads without signing in", async () => {
    const { canApplicantUpload } = await import("@/server/files-policy");
    expect(canApplicantUpload("registration_receipt")).toBe(true);
    expect(canApplicantUpload("registration_cv")).toBe(true);
    expect(canApplicantUpload("registration_case_study")).toBe(true);
    expect(canApplicantUpload("policy_document")).toBe(false);
    expect(canApplicantUpload("syllabus_material")).toBe(false);
    expect(canApplicantUpload("__proto__")).toBe(false);
  });

  it("registration files are readable by admins only", () => {
    expect(canRead("admin", "registration_receipt")).toBe(true);
    expect(canRead("student", "registration_receipt")).toBe(false);
    expect(canUpload("student", "registration_cv")).toBe(false);
    expect(canUpload("admin", "registration_cv")).toBe(false);
  });
});

describe("payment receipts (FR-7.2)", () => {
  it("are uploaded by admins onto an existing payment and read by admins", () => {
    expect(canUpload("admin", "payment_receipt")).toBe(true);
    expect(canUpload("student", "payment_receipt")).toBe(false);
    expect(canRead("student", "payment_receipt")).toBe(false);
    expect(ownerRule("payment_receipt")?.owner).toBe("required");
  });
});

describe("class materials and notice attachments (FR-5.2, FR-9.1)", () => {
  it("are uploaded by admins onto an existing class or notice", () => {
    expect(canUpload("admin", "class_material")).toBe(true);
    expect(canUpload("student", "class_material")).toBe(false);
    expect(ownerRule("class_material")?.maxFiles).toBe(10);
    expect(ownerRule("class_material")?.owner).toBe("required");
    expect(canUpload("admin", "notice_attachment")).toBe(true);
    expect(canUpload("student", "notice_attachment")).toBe(false);
    expect(ownerRule("notice_attachment")?.owner).toBe("required");
  });
});
