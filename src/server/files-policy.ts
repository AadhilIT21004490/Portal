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
  upload: "admin" | "applicant" | "student";
  /**
   * "admin": admins only. "any_signed_in": every signed-in user.
   * "related": admins, and students the record belongs to (their own payment,
   * their batch's class, a notice that reaches them): checked against the
   * database by STUDENT_CAN_READ in src/server/services/files.ts (NFR-1.3).
   */
  read: "admin" | "any_signed_in" | "related";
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
  /** Materials pre-uploaded per syllabus class number (FR-3.4, FR-5.2). Students of the course read them. */
  syllabus_material: {
    kind: "material",
    maxFiles: 10,
    upload: "admin",
    read: "related",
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
  /** Receipts on a payment (FR-7.2, FR-15.4). The student it belongs to reads them. */
  payment_receipt: {
    kind: "receipt",
    maxFiles: 3,
    upload: "admin",
    read: "related",
    owner: "required",
  },
  /** Materials of one class of a batch, up to 10 (FR-5.2). Students of the batch read them (FR-15.2). */
  class_material: {
    kind: "material",
    maxFiles: 10,
    upload: "admin",
    read: "related",
    owner: "required",
  },
  /** Attachments on a notice (FR-9.1). Students it reaches read them (FR-15.6). */
  notice_attachment: {
    kind: "material",
    maxFiles: 3,
    upload: "admin",
    read: "related",
    owner: "required",
  },
  /**
   * Receipts a student attaches in Pay & upload (FR-15.4), under a draft key
   * from the browser until the payment is submitted; then they move to
   * payment_receipt. Only the student who uploaded them can use them.
   */
  student_receipt_draft: {
    kind: "receipt",
    maxFiles: 3,
    upload: "student",
    read: "related",
    owner: "draft",
  },
  /**
   * Interview files of one mock: the brief and the interviewer's questions
   * (FR-10.3). Admin-only: the questions must not reach the candidate.
   */
  mock_file: {
    kind: "material",
    maxFiles: 10,
    upload: "admin",
    read: "admin",
    owner: "required",
  },
  /** The report of one mock (FR-10.4). Uploading it marks the report Sent; the candidate downloads it. */
  mock_report: {
    kind: "document",
    maxFiles: 1,
    upload: "admin",
    read: "related",
    owner: "required",
  },
  /** Study materials for one candidate, owned by their enrolment (FR-10.5). */
  candidate_material: {
    kind: "material",
    maxFiles: 10,
    upload: "admin",
    read: "related",
    owner: "required",
  },
  /** Question paper and brief of a module assessment (FR-11.1). Students of the batch read them. */
  assessment_paper: {
    kind: "material",
    maxFiles: 10,
    upload: "admin",
    read: "related",
    owner: "required",
  },
  /**
   * Work a student attaches before submitting (FR-15.9), under a browser draft
   * key; on submit it moves to submission_file on the new version.
   */
  submission_draft: {
    kind: "material",
    maxFiles: 10,
    upload: "student",
    read: "related",
    owner: "draft",
  },
  /** Files of one submitted version (FR-11.2). ACL uploads here for work received by email or WhatsApp (FR-11.3). */
  submission_file: {
    kind: "material",
    maxFiles: 10,
    upload: "admin",
    read: "related",
    owner: "required",
  },
  /** The marked script ACL attaches to a marked version (FR-11.3). */
  marked_script: {
    kind: "material",
    maxFiles: 3,
    upload: "admin",
    read: "related",
    owner: "required",
  },
  /** Receipts and invoices for an expense (FR-8.1). Admin-only. */
  expense_receipt: {
    kind: "receipt",
    maxFiles: 5,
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

/** Readable with no record check: admins, and anyone for "any_signed_in". */
export function canRead(role: "admin" | "student", ownerType: string): boolean {
  return readAccess(role, ownerType) === "allow";
}

/**
 * "allow", "deny", or "related": a student may read it only if the record is
 * theirs, which the files service checks (NFR-1.3).
 */
export function readAccess(
  role: "admin" | "student",
  ownerType: string,
): "allow" | "deny" | "related" {
  const rule = ownerRule(ownerType);
  if (!rule) return "deny";
  if (role === "admin" || rule.read === "any_signed_in") return "allow";
  return rule.read === "related" ? "related" : "deny";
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
