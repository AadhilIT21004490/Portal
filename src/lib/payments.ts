/** Payment labels shared by the admin tables and the Excel exports. */

export const PAYMENT_STATUS_LABEL = {
  pending: "Awaiting check",
  confirmed: "Confirmed",
  rejected: "Rejected",
} as const;

export const PAYMENT_SOURCE_LABEL = {
  admin: "ACL",
  student: "Student upload",
  registration: "Registration",
} as const;
