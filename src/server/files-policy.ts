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
  upload: "admin";
  /** "admin": admins only. Later: "batch", "owner" for student-visible files. */
  read: "admin" | "any_signed_in";
  /** "required": every file belongs to a record (ownerId), checked to exist before upload. */
  owner: "none" | "required";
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
};

export function ownerRule(ownerType: string): FileOwnerRule | null {
  return Object.hasOwn(FILE_OWNER_RULES, ownerType) ? FILE_OWNER_RULES[ownerType]! : null;
}

export function canUpload(role: "admin" | "student", ownerType: string): boolean {
  const rule = ownerRule(ownerType);
  return !!rule && rule.upload === role;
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
