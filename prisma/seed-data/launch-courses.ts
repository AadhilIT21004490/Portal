/**
 * The four launch courses (spec A1.2) and their batches and sessions (B6 Phase 2).
 *
 * TO CONFIRM WITH ACL (open item O-9 and Phase 2 report):
 * - fees and mock package prices come from the prototype's sample data;
 * - batch and session dates, class days and times are not known, so they are blank;
 * - statuses are a best guess for December 2026;
 * - Advanced QS'ing module names are placeholders;
 * - syllabi (class numbers and topics) are not supplied yet, so none are seeded.
 * ACL can correct all of this in the app; the seed only adds what is missing.
 */

export interface LaunchCourse {
  name: string;
  code: string;
  currency: string;
  defaultFee: string;
  grouping: "batch" | "session";
  type: "standard" | "mock_interview";
  colour: "navy" | "midnight" | "royal" | "coral" | "ember";
  plansAllowed: number[];
  defaultPlan: number;
  hasAssessments: boolean;
  moduleNames: string[];
  mockPrices: Record<string, string> | null;
  batches: { code: string; status: "upcoming" | "running" | "completed" }[];
}

const classCourse: Pick<
  LaunchCourse,
  | "currency"
  | "grouping"
  | "type"
  | "plansAllowed"
  | "defaultPlan"
  | "hasAssessments"
  | "moduleNames"
  | "mockPrices"
> = {
  currency: "LKR",
  grouping: "batch",
  type: "standard",
  plansAllowed: [1, 2, 3],
  defaultPlan: 1,
  hasAssessments: false,
  moduleNames: [],
  mockPrices: null,
};

export const LAUNCH_COURSES: LaunchCourse[] = [
  {
    ...classCourse,
    name: "QS Practice",
    code: "QSP",
    defaultFee: "50000.00",
    colour: "navy",
    batches: [
      { code: "B11", status: "completed" },
      { code: "B12", status: "running" },
    ],
  },
  {
    ...classCourse,
    name: "Advanced QS'ing",
    code: "AQS",
    defaultFee: "75000.00",
    colour: "coral",
    hasAssessments: true,
    moduleNames: ["Module 1", "Module 2", "Module 3", "Module 4", "Module 5", "Module 6"],
    batches: [{ code: "A3", status: "running" }],
  },
  {
    ...classCourse,
    name: "Applied AI for Quantity Surveyors and Construction Professionals",
    code: "AI",
    defaultFee: "60000.00",
    colour: "royal",
    batches: [{ code: "AI-1", status: "running" }],
  },
  {
    name: "Mock Interview Program",
    code: "MIP",
    currency: "SAR",
    defaultFee: "300.00",
    grouping: "session",
    type: "mock_interview",
    colour: "ember",
    plansAllowed: [1],
    defaultPlan: 1,
    hasAssessments: false,
    moduleNames: [],
    mockPrices: { "1": "300.00", "2": "550.00", "3": "750.00" },
    batches: [
      { code: "Nov 2025 APC", status: "completed" },
      { code: "May 2026 APC", status: "completed" },
      { code: "Nov 2026 APC", status: "running" },
    ],
  },
];
