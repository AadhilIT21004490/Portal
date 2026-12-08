import type { FileKind } from "@/lib/files";

/**
 * Who may upload and read files of each owner type (NFR-1.3, NFR-1.5).
 * Each phase adds its owner types here: class materials, receipts, reports...
 * Pure so it is unit tested.
 */

export interface FileOwnerRule {
  /** Allow-list and size limit from src/lib/files.ts. */
  kind: FileKind;
  maxFiles: number;
  /** "applicant": the public registration form, with no account (FR-16.6, FR-12.3). */
  upload: "admin" | "applicant";
  /** "admin": admins only. Later: "batch", "owner" for student-visible files. */
  read: "admin" | "any_signed_in";
  /** "required": every file belongs to a record (ownerId), checked to exist before upload.
   *  "draft": uploaded before the record exists, under a random draft key; moved to the record on submit. */
  owner: "none" | "required" | "draft";
}

export const FILE_OWNER_RULES: Record<string, FileOwnerRule> = {
  /** Terms and refund policy shown on registration forms (O-4). Public read once forms exist. */
  policy_document: {
    kind: "material",
    maxFiles: 1,
    upload: "admin",
    read: "any_signed_in",
    owner: "none",
  },
  /** Materials pre-uploaded per syllabus class number (FR-3.4, FR-5.2). Students see them from Phase 5. */
  syllabus_material: {
    kind: "material",
    maxFiles: 10,
    upload: "admin",
    read: "admin",
    owner: "required",
  },
  /** Registration receipts, 1 to 3 (FR-16.6). Admin-only to read. */
  registration_receipt: {
    kind: "receipt",
    maxFiles: 3,
    upload: "applicant",
    read: "admin",
    owner: "draft",
  },
  /** Mock Interview candidate CV (FR-12.3). */
  registration_cv: {
    kind: "document",
    maxFiles: 1,
    upload: "applicant",
    read: "admin",
    owner: "draft",
  },
  /** Receipts on a payment ACL recorded or checked (FR-7.2). Students read their own from Phase 6. */
  payment_receipt: {
    kind: "receipt",
    maxFiles: 3,
    upload: "admin",
    read: "admin",
    owner: "required",
  },
  /** Materials of one class of a batch, up to 10 (FR-5.2). Students of the batch read them from Phase 6. */
  class_material: {
    kind: "material",
    maxFiles: 10,
    upload: "admin",
    read: "admin",
    owner: "required",
  },
  /** Attachments on a notice (FR-9.1). Students it reaches read them from Phase 6. */
  notice_attachment: {
    kind: "material",
    maxFiles: 3,
    upload: "admin",
    read: "admin",
    owner: "required",
  },
  /** Mock Interview case study reports (FR-12.3). */
  registration_case_study: {
    kind: "document",
    maxFiles: 3,
    upload: "applicant",
    read: "admin",
    owner: "draft",
  },
};

export function ownerRule(ownerType: string): FileOwnerRule | null {
  return Object.hasOwn(FILE_OWNER_RULES, ownerType) ? FILE_OWNER_RULES[ownerType]! : null;
}

/** Signed-in uploads. Applicant uploads go through canApplicantUpload instead. */
export function canUpload(role: "admin" | "student", ownerType: string): boolean {
  const rule = ownerRule(ownerType);
  return !!rule && rule.upload === role;
}

export function canApplicantUpload(ownerType: string): boolean {
  return ownerRule(ownerType)?.upload === "applicant";
}

export function canRead(role: "admin" | "student", ownerType: string): boolean {
  const rule = ownerRule(ownerType);
  if (!rule) return false;
  if (role === "admin") return true;
  return rule.read === "any_signed_in";
}

/** Storage key: owner type / year / file id / cleaned name. The id makes it unique. */
export function storageKeyFor(
  ownerType: string,
  fileId: string,
  name: string,
  now = new Date(),
): string {
  const clean = name
    .normalize("NFKD")
    .replace(/[^\w.\-]+/g, "_")
    .replace(/_+/g, "_")
    .slice(-120);
  return `${ownerType}/${now.getUTCFullYear()}/${fileId}/${clean || "file"}`;
}
