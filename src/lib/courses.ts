/** Course and batch constants shared by forms and the server (FR-2.5, FR-3.3). */

export const WEEKDAYS = ["Mon", "Tue", "Wed", "Thu", "Fri", "Sat", "Sun"] as const;
export type Weekday = (typeof WEEKDAYS)[number];

export const PLAN_LABELS: Record<number, string> = {
  1: "Full payment",
  2: "2 payments (advance + final)",
  3: "3 payments",
};

export const MODULE_COUNT = 6;
export const MOCK_PACKAGES = [1, 2, 3] as const;

export const BATCH_STATUSES = ["upcoming", "running", "completed"] as const;
export type BatchStatusValue = (typeof BATCH_STATUSES)[number];

export const BATCH_STATUS_LABELS: Record<BatchStatusValue, "Upcoming" | "Running" | "Completed"> = {
  upcoming: "Upcoming",
  running: "Running",
  completed: "Completed",
};

/** "Batch" or "Session", for labels that depend on the course grouping. */
export function groupWord(grouping: "batch" | "session", plural = false) {
  if (grouping === "batch") return plural ? "batches" : "batch";
  return plural ? "sessions" : "session";
}

/**
 * Sections of the batch / session workspace (spec A2 intro, B2). Sections not
 * built yet show a placeholder naming the phase that builds them.
 */
export interface WorkspaceSection {
  slug: string;
  label: string;
  phase: number;
  requirements: string;
}

const CLASS_SECTIONS: WorkspaceSection[] = [
  { slug: "students", label: "Student details", phase: 3, requirements: "FR-4.1, FR-4.2, FR-4.6" },
  { slug: "classes", label: "Classes & slides", phase: 5, requirements: "FR-5.1 to FR-5.6" },
  { slug: "assessments", label: "Assessments", phase: 7, requirements: "FR-11.1 to FR-11.3" },
  { slug: "payments", label: "Payments", phase: 4, requirements: "FR-7.1 to FR-7.8" },
  { slug: "notices", label: "Notices", phase: 5, requirements: "FR-9.1, FR-9.2" },
  { slug: "settings", label: "Batch settings", phase: 2, requirements: "FR-3.3" },
  { slug: "preview", label: "Student portal preview", phase: 6, requirements: "FR-15.x" },
];

const SESSION_SECTIONS: WorkspaceSection[] = [
  { slug: "candidates", label: "Candidate details", phase: 3, requirements: "FR-10.2, FR-10.8" },
  { slug: "schedule", label: "Interview schedule", phase: 7, requirements: "FR-10.3" },
  { slug: "reports", label: "Interview reports", phase: 7, requirements: "FR-10.4, FR-10.7" },
  { slug: "payments", label: "Payments", phase: 4, requirements: "FR-10.6, FR-7.x" },
  { slug: "notices", label: "Notices", phase: 5, requirements: "FR-9.1, FR-9.2" },
  { slug: "settings", label: "Session settings", phase: 2, requirements: "FR-3.3" },
];

export function workspaceSections(
  grouping: "batch" | "session",
  hasAssessments: boolean,
): WorkspaceSection[] {
  if (grouping === "session") return SESSION_SECTIONS;
  return CLASS_SECTIONS.filter((s) => s.slug !== "assessments" || hasAssessments);
}
