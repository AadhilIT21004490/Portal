import type { CourseTone } from "@/components/kit/tones";
import type { BATCH_STATUSES } from "@/lib/courses";

/** Form values shared by server pages and the client forms (no "use client": servers call these). */

export interface CourseFormValues {
  name: string;
  code: string;
  description: string;
  kind: "class" | "mock";
  currency: string;
  defaultFee: string;
  plansAllowed: number[];
  defaultPlan: number;
  colour: CourseTone;
  hasAssessments: boolean;
  moduleNames: string[];
  mockPrices: Record<string, string>;
}

export const EMPTY_COURSE: CourseFormValues = {
  name: "",
  code: "",
  description: "",
  kind: "class",
  currency: "LKR",
  defaultFee: "",
  plansAllowed: [1, 2, 3],
  defaultPlan: 1,
  colour: "navy",
  hasAssessments: false,
  moduleNames: [],
  mockPrices: {},
};

/** Plain values only: this crosses from the server page to the browser. */
export interface BatchCourseInfo {
  id: string;
  grouping: "batch" | "session";
  currency: string;
  defaultFee: string;
  defaultPlan: number;
  plansAllowed: number[];
  syllabusCount: number;
}

export interface BatchValues {
  code: string;
  status: (typeof BATCH_STATUSES)[number];
  startDate: string;
  endDate: string;
  totalClasses: string;
  classDays: string[];
  classStartTime: string;
  classEndTime: string;
  fee: string;
  defaultPlan: string;
  whatsappGroupUrl: string;
  firstDueDate: string;
  secondDueDate: string;
  finalDueDate: string;
}

export function newBatchValues(course: BatchCourseInfo): BatchValues {
  return {
    code: "",
    status: "upcoming",
    startDate: "",
    endDate: "",
    totalClasses: course.syllabusCount ? String(course.syllabusCount) : "",
    classDays: [],
    classStartTime: "",
    classEndTime: "",
    fee: course.defaultFee,
    defaultPlan: String(course.defaultPlan),
    whatsappGroupUrl: "",
    firstDueDate: "",
    secondDueDate: "",
    finalDueDate: "",
  };
}
