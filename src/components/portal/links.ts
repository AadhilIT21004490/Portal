/**
 * Where portal links go. Students use /portal/...; an admin's read-only
 * preview (FR-18.1) uses its own page with ?tab=, and has no upload link.
 */
export type PortalTab = "home" | "classes" | "payments" | "notices" | "profile";

export interface PortalLinks {
  tab: (t: PortalTab) => string;
  /** Null in the preview: admins do not upload as the student. */
  upload: ((enrolmentId: string) => string) | null;
}

export const STUDENT_LINKS: PortalLinks = {
  tab: (t) => (t === "home" ? "/portal" : `/portal/${t}`),
  upload: (id) => `/portal/payments/upload?enrolment=${id}`,
};

export function previewLinks(studentId: string): PortalLinks {
  return {
    tab: (t) => `/admin/students/${studentId}/portal${t === "home" ? "" : `?tab=${t}`}`,
    upload: null,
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
