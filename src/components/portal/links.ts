/**
 * Where portal links go. Students use /portal/...; an admin's read-only
 * preview (FR-18.1) uses its own page with ?tab=, and has no upload link.
 */
export type PortalTab =
  "home" | "classes" | "mocks" | "assessments" | "payments" | "notices" | "profile";

export interface PortalLinks {
  tab: (t: PortalTab) => string;
  /** Null in the preview: admins do not upload as the student. */
  upload: ((enrolmentId: string) => string) | null;
  /** False in the preview: admins do not submit assessments as the student. */
  canSubmit: boolean;
}

export const STUDENT_LINKS: PortalLinks = {
  tab: (t) => (t === "home" ? "/portal" : `/portal/${t}`),
  upload: (id) => `/portal/payments/upload?enrolment=${id}`,
  canSubmit: true,
};

export function previewLinks(studentId: string): PortalLinks {
  return {
    tab: (t) => `/admin/students/${studentId}/portal${t === "home" ? "" : `?tab=${t}`}`,
    upload: null,
    canSubmit: false,
  };
}

export const CLASS_STATE_LABEL = {
  upcoming: "Upcoming",
  today: "Today",
  done: "Completed",
} as const;

export const STUDENT_PAYMENT_LABEL = {
  pending: "Awaiting check",
  confirmed: "Confirmed",
  rejected: "Not accepted",
} as const;

export const pad2 = (n: number) => String(n).padStart(2, "0");

/** Which portal tabs a student has (FR-15.8, FR-15.9): classes, mocks and assessments depend on their courses. */
export function portalTabs(has: { classes: boolean; mocks: boolean; assessments: boolean }) {
  return (
    [
      { value: "home", label: "Home" },
      { value: "classes", label: "My classes", show: has.classes },
      { value: "mocks", label: "My mocks", show: has.mocks },
      { value: "assessments", label: "Assessments", show: has.assessments },
      { value: "payments", label: "My payments" },
      { value: "notices", label: "Notices" },
      { value: "profile", label: "Profile" },
    ] as { value: PortalTab; label: string; show?: boolean }[]
  ).filter((t) => t.show !== false);
}
