import "server-only";
import { cache } from "react";
import { notFound } from "next/navigation";
import { z } from "zod";
import type { CourseTone } from "@/components/kit/tones";
import { getBatch } from "@/server/services/batches";
import { getCourse, type CourseRow } from "@/server/services/courses";
import type { CourseFormValues } from "./form-values";

const uuid = z.uuid();

/** The live course for a route, or a 404. Cached per request (layout and page share it). */
export const loadCourse = cache(async (courseId: string) => {
  if (!uuid.safeParse(courseId).success) notFound();
  return (await getCourse(courseId)) ?? notFound();
});

/** The live batch or session of a live course, or a 404. */
export const loadBatch = cache(async (courseId: string, batchId: string) => {
  if (!uuid.safeParse(courseId).success || !uuid.safeParse(batchId).success) notFound();
  return (await getBatch(courseId, batchId)) ?? notFound();
});

export function courseFormValues(c: CourseRow): CourseFormValues {
  return {
    name: c.name,
    code: c.code,
    description: c.description ?? "",
    kind: c.type === "mock_interview" ? "mock" : "class",
    currency: c.currency,
    defaultFee: c.defaultFee.toString(),
    plansAllowed: c.plansAllowed,
    defaultPlan: c.defaultPlan,
    colour: c.colour as CourseTone,
    hasAssessments: c.hasAssessments,
    moduleNames: c.moduleNames,
    mockPrices: (c.mockPrices ?? {}) as Record<string, string>,
  };
}
