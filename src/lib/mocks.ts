/** Mock Interview and assessment constants shared by forms and the server (FR-10.3, FR-10.7, FR-11.1). */

export const MOCK_STATUSES = ["scheduled", "completed", "cancelled", "no_show"] as const;
export type MockStatusValue = (typeof MOCK_STATUSES)[number];

export const MOCK_STATUS_LABEL: Record<
  MockStatusValue,
  "Scheduled" | "Completed" | "Cancelled" | "No-show"
> = {
  scheduled: "Scheduled",
  completed: "Completed",
  cancelled: "Cancelled",
  no_show: "No-show",
};

/** Suggestions for the interview type; ACL can type any other. */
export const MOCK_KINDS = [
  "APC final assessment",
  "Competency-based interview",
  "Technical interview",
  "Job interview",
] as const;

/** The five score sheet criteria, each 1 to 10 (FR-10.7). */
export const SCORE_CRITERIA = [
  { key: "technical", label: "Technical QS knowledge" },
  { key: "measurement", label: "Measurement & BOQ" },
  { key: "commercial", label: "Contracts & commercial" },
  { key: "communication", label: "Communication" },
  { key: "confidence", label: "Confidence & presentation" },
] as const;
export type ScoreKey = (typeof SCORE_CRITERIA)[number]["key"];
export const SCORE_MAX_TOTAL = SCORE_CRITERIA.length * 10;

export const VERDICTS = ["interview_ready", "nearly_ready", "needs_practice"] as const;
export type VerdictValue = (typeof VERDICTS)[number];
export const VERDICT_LABEL: Record<VerdictValue, string> = {
  interview_ready: "Interview ready",
  nearly_ready: "Nearly ready",
  needs_practice: "Needs more practice",
};

export const mockLabel = (n: number) => `Mock ${n}`;

/** A mark without trailing zeros: "45", "45.5". */
export function formatMark(mark: string | number | { toString(): string }): string {
  const n = Number(mark.toString());
  return Number.isInteger(n) ? String(n) : String(Math.round(n * 100) / 100);
}

/** Shown in help text; the rule itself is mockReportStatus() in src/server/status.ts. */
export const REPORT_DAYS_LABEL = "3 days";
