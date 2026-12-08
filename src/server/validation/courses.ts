import { z } from "zod";
import { COURSE_TONES, type CourseTone } from "@/components/kit/tones";
import { BATCH_STATUSES, MOCK_PACKAGES, WEEKDAYS } from "@/lib/courses";
import { PAYMENT_CURRENCIES } from "@/lib/currency";
import { parseDateInput } from "@/lib/dates";
import { parseMoneyInput } from "@/lib/money";

export { BATCH_STATUSES, MOCK_PACKAGES, MODULE_COUNT, PLAN_LABELS, WEEKDAYS } from "@/lib/courses";

/**
 * Form validation for courses, syllabus items and batches (FR-2.5, FR-3.3, FR-3.4).
 * Pure (no database) so it is unit tested; the services call it and the
 * database constraints in the Phase 2 migration back it up.
 */

const TONE_KEYS = Object.keys(COURSE_TONES) as [CourseTone, ...CourseTone[]];

/** FormData to a plain object; keys in `arrays` keep every value (checkbox groups). */
export function formToObject(form: FormData, arrays: string[] = []) {
  const out: Record<string, unknown> = {};
  for (const key of new Set(form.keys())) {
    const values = form.getAll(key).filter((v): v is string => typeof v === "string");
    out[key] = arrays.includes(key) ? values : (values[0] ?? "");
  }
  for (const key of arrays) out[key] ??= [];
  return out;
}

const blankToUndefined = (v: unknown) => (typeof v === "string" && v.trim() === "" ? undefined : v);

const optionalText = (max: number) =>
  z.preprocess(blankToUndefined, z.string().trim().max(max).optional());

const checkbox = z.preprocess((v) => v === "on" || v === "true" || v === true, z.boolean());

const planNumber = z.coerce.number().int().min(1).max(3);

const time = z.preprocess(
  blankToUndefined,
  z
    .string()
    .regex(/^([01]\d|2[0-3]):[0-5]\d$/, "Use a time like 18:30")
    .optional(),
);

const date = (label: string) =>
  z.preprocess(
    blankToUndefined,
    z
      .string()
      .optional()
      .transform((v, ctx) => {
        if (v === undefined) return null;
        const d = parseDateInput(v);
        if (!d) {
          ctx.addIssue({ code: "custom", message: `Enter a valid ${label}` });
          return z.NEVER;
        }
        return d;
      }),
  );

const WHATSAPP_HOSTS = new Set(["chat.whatsapp.com", "wa.me", "whatsapp.com", "www.whatsapp.com"]);

const whatsappUrl = z.preprocess(
  blankToUndefined,
  z
    .string()
    .trim()
    .optional()
    .refine((v) => {
      if (v === undefined) return true;
      try {
        const u = new URL(v);
        return u.protocol === "https:" && WHATSAPP_HOSTS.has(u.hostname);
      } catch {
        return false;
      }
    }, "Paste the group invite link, e.g. https://chat.whatsapp.com/…"),
);

// ---------------------------------------------------------------------------
// Course
// ---------------------------------------------------------------------------

export const courseInputSchema = z
  .object({
    name: z.string().trim().min(2, "Enter the course name").max(120),
    code: z
      .string()
      .trim()
      .toUpperCase()
      .regex(/^[A-Z0-9][A-Z0-9-]{0,11}$/, "1–12 letters, digits or dashes, e.g. QSP"),
    description: optionalText(2000),
    kind: z.enum(["class", "mock"], { error: "Choose the kind of course" }),
    currency: z.enum(PAYMENT_CURRENCIES, { error: "Choose a currency" }),
    defaultFee: z.string().optional(),
    plansAllowed: z.array(planNumber).default([]),
    defaultPlan: z.preprocess(blankToUndefined, planNumber.optional()),
    colour: z.enum(TONE_KEYS, { error: "Choose a tile colour" }),
    hasAssessments: checkbox,
    module1: optionalText(80),
    module2: optionalText(80),
    module3: optionalText(80),
    module4: optionalText(80),
    module5: optionalText(80),
    module6: optionalText(80),
    mockPrice1: z.string().optional(),
    mockPrice2: z.string().optional(),
    mockPrice3: z.string().optional(),
  })
  .transform((v, ctx) => {
    const isMock = v.kind === "mock";
    let defaultFee: string | null = null;
    let mockPrices: Record<string, string> | null = null;
    let plansAllowed = [...new Set(v.plansAllowed)].sort();
    let defaultPlan = v.defaultPlan ?? plansAllowed[0] ?? 1;

    if (isMock) {
      mockPrices = {};
      for (const n of MOCK_PACKAGES) {
        const raw = v[`mockPrice${n}`] ?? "";
        const parsed = parseMoneyInput(raw);
        if (parsed === null)
          ctx.addIssue({
            code: "custom",
            path: [`mockPrice${n}`],
            message: `Enter the price for ${n} mock${n > 1 ? "s" : ""}`,
          });
        else mockPrices[String(n)] = parsed;
      }
      // Mock packages are paid in full; the fee is the 1-mock price.
      defaultFee = mockPrices["1"] ?? null;
      plansAllowed = [1];
      defaultPlan = 1;
    } else {
      defaultFee = parseMoneyInput(v.defaultFee ?? "");
      if (defaultFee === null)
        ctx.addIssue({
          code: "custom",
          path: ["defaultFee"],
          message: "Enter the fee as an amount, e.g. 50,000",
        });
      if (plansAllowed.length === 0)
        ctx.addIssue({
          code: "custom",
          path: ["plansAllowed"],
          message: "Allow at least one payment plan",
        });
      else if (!plansAllowed.includes(defaultPlan))
        ctx.addIssue({
          code: "custom",
          path: ["defaultPlan"],
          message: "The default plan must be one of the allowed plans",
        });
    }

    const hasAssessments = !isMock && v.hasAssessments;
    const moduleNames = hasAssessments
      ? [v.module1, v.module2, v.module3, v.module4, v.module5, v.module6].map((m) => m ?? "")
      : [];
    moduleNames.forEach((m, i) => {
      if (!m)
        ctx.addIssue({
          code: "custom",
          path: [`module${i + 1}`],
          message: `Name module ${i + 1}`,
        });
    });

    return {
      name: v.name,
      code: v.code,
      description: v.description ?? null,
      type: isMock ? ("mock_interview" as const) : ("standard" as const),
      grouping: isMock ? ("session" as const) : ("batch" as const),
      currency: v.currency,
      defaultFee: defaultFee ?? "0.00",
      plansAllowed,
      defaultPlan,
      colour: v.colour,
      hasAssessments,
      moduleNames,
      mockPrices,
    };
  });

export type CourseInput = z.output<typeof courseInputSchema>;

export function parseCourseForm(form: FormData) {
  return courseInputSchema.safeParse(formToObject(form, ["plansAllowed"]));
}

// ---------------------------------------------------------------------------
// Syllabus
// ---------------------------------------------------------------------------

export const syllabusItemSchema = z.object({
  number: z.coerce.number({ error: "Enter the class number" }).int().min(1).max(500),
  topic: z.string().trim().min(1, "Enter the topic").max(200),
});

/**
 * "Add several topics": one topic per line, numbered on from `startAt`.
 * A leading "12." or "Class 12 -" is dropped so a pasted list keeps clean topics.
 */
export function parseTopicLines(text: string, startAt: number) {
  return text
    .split(/\r?\n/)
    .map((l) =>
      l
        .replace(/^\s*(class\s*)?\d+\s*[.):\-–]\s*/i, "")
        .trim()
        .slice(0, 200),
    )
    .filter(Boolean)
    .map((topic, i) => ({ number: startAt + i, topic }));
}

// ---------------------------------------------------------------------------
// Batch / session
// ---------------------------------------------------------------------------

const batchBaseSchema = z.object({
  code: z.string().trim().min(1, "Enter the code, e.g. B12").max(40),
  status: z.enum(BATCH_STATUSES).default("upcoming"),
  startDate: date("start date"),
  endDate: date("end date"),
  whatsappGroupUrl: whatsappUrl,
  firstDueDate: date("due date"),
  secondDueDate: date("due date"),
  finalDueDate: date("due date"),
});

const classFieldsSchema = z.object({
  totalClasses: z.preprocess(
    blankToUndefined,
    z.coerce.number().int().min(1, "At least 1").max(500).optional(),
  ),
  classDays: z.array(z.enum(WEEKDAYS)).default([]),
  classStartTime: time,
  classEndTime: time,
  fee: z.string().optional(),
  defaultPlan: z.preprocess(blankToUndefined, planNumber.optional()),
});

/** Batch of a class course: dates, class days and time, fee and plan (FR-3.3). */
export function parseBatchForm(form: FormData, grouping: "batch" | "session") {
  const raw = formToObject(form, ["classDays"]);
  const schema =
    grouping === "session" ? batchBaseSchema : batchBaseSchema.extend(classFieldsSchema.shape);
  return schema
    .transform((v, ctx) => {
      if (v.startDate && v.endDate && v.endDate < v.startDate)
        ctx.addIssue({
          code: "custom",
          path: ["endDate"],
          message: "The end date is before the start date",
        });
      const dues = [v.firstDueDate, grouping === "batch" ? v.secondDueDate : null, v.finalDueDate];
      const set = dues.filter((d): d is Date => !!d);
      if (set.some((d, i) => i > 0 && set[i - 1]!.getTime() > d.getTime()))
        ctx.addIssue({
          code: "custom",
          path: ["finalDueDate"],
          message: "Due dates must run in order: 1st, 2nd, final",
        });
      const c = v as typeof v & Partial<z.output<typeof classFieldsSchema>>;
      let fee: string | null = null;
      if (grouping === "batch") {
        fee = parseMoneyInput(c.fee ?? "");
        if (fee === null)
          ctx.addIssue({
            code: "custom",
            path: ["fee"],
            message: "Enter the fee as an amount, e.g. 50,000",
          });
        if (c.classStartTime && c.classEndTime && c.classEndTime <= c.classStartTime)
          ctx.addIssue({
            code: "custom",
            path: ["classEndTime"],
            message: "The end time is before the start time",
          });
      }
      const days = [...new Set(c.classDays ?? [])].sort(
        (a, b) => WEEKDAYS.indexOf(a) - WEEKDAYS.indexOf(b),
      );
      return {
        code: v.code,
        status: v.status,
        startDate: v.startDate,
        endDate: v.endDate,
        whatsappGroupUrl: v.whatsappGroupUrl ?? null,
        // Sessions are paid in one go: only the first date applies.
        firstDueDate: v.firstDueDate,
        secondDueDate: grouping === "batch" ? v.secondDueDate : null,
        finalDueDate: grouping === "batch" ? v.finalDueDate : null,
        totalClasses: c.totalClasses ?? null,
        classDays: days,
        classStartTime: c.classStartTime ?? null,
        classEndTime: c.classEndTime ?? null,
        fee,
        defaultPlan: grouping === "batch" ? (c.defaultPlan ?? null) : null,
      };
    })
    .safeParse(raw);
}

export type BatchInput = Extract<ReturnType<typeof parseBatchForm>, { success: true }>["data"];
