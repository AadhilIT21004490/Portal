import { z } from "zod";
import { colomboDateTime } from "@/lib/dates";

/**
 * Class and notice forms (FR-5.1 to FR-5.6, FR-9.1, FR-9.2). Pure and unit
 * tested; the services repeat the checks that need the database.
 */

const blank = (v: unknown) => (typeof v === "string" && v.trim() === "" ? undefined : v);
const optionalText = (max: number) => z.preprocess(blank, z.string().trim().max(max).optional());
const checkbox = z.preprocess((v) => v === "on" || v === "true" || v === true, z.boolean());

function isHttps(text: string) {
  try {
    const u = new URL(text);
    return u.protocol === "https:" && !!u.hostname;
  } catch {
    return false;
  }
}

/** Teams, Zoom or any https meeting link (FR-5.5). */
const meetingLink = z.preprocess(
  blank,
  z
    .string()
    .trim()
    .max(1000)
    .refine(isHttps, "Paste the full meeting link, starting with https://")
    .optional(),
);

/** One https link per line (FR-5.6), at most 10. */
const linkLines = z.preprocess(
  (v) =>
    typeof v === "string"
      ? v
          .split(/\r?\n/)
          .map((l) => l.trim())
          .filter(Boolean)
      : [],
  z
    .array(z.string().max(1000).refine(isHttps, "Each link must start with https://"))
    .max(10, "Add at most 10 links"),
);

/** Topic, meeting link, lecturer, notes and links of a class; optionally for every batch. */
export const classDetailsSchema = z.object({
  topic: optionalText(200),
  meetingLink,
  lecturer: optionalText(120),
  notes: optionalText(4000),
  links: linkLines,
  allBatches: checkbox,
});
export type ClassDetailsInput = z.infer<typeof classDetailsSchema>;

/** New or first date and time of a class, in Sri Lanka time (FR-5.4). */
export const classScheduleSchema = z
  .object({
    date: z.string({ error: "Pick the date" }),
    start: z.string({ error: "Enter the start time" }),
    end: z.preprocess(blank, z.string().optional()),
    notify: checkbox,
  })
  .transform((v, ctx) => {
    const startsAt = colomboDateTime(v.date, v.start);
    if (!startsAt) {
      ctx.addIssue({
        code: "custom",
        path: ["date"],
        message: "Enter a valid date and start time",
      });
      return z.NEVER;
    }
    let endsAt: Date | null = null;
    if (v.end) {
      endsAt = colomboDateTime(v.date, v.end);
      if (!endsAt || endsAt <= startsAt) {
        ctx.addIssue({
          code: "custom",
          path: ["end"],
          message: "The end time must be after the start",
        });
        return z.NEVER;
      }
    }
    return { startsAt, endsAt, notify: v.notify };
  });
export type ClassScheduleInput = z.infer<typeof classScheduleSchema>;

export const NOTICE_AUDIENCES = ["all", "course", "batch"] as const;

/** A notice to every student, one course or one batch (FR-9.1, FR-9.2). */
export const noticeSchema = z
  .object({
    audience: z.enum(NOTICE_AUDIENCES, { error: "Choose who sees it" }),
    courseId: z.preprocess(blank, z.uuid().optional()),
    batchId: z.preprocess(blank, z.uuid().optional()),
    title: z.string().trim().min(1, "Enter a title").max(200),
    body: z.string().trim().min(1, "Write the notice").max(10000),
    email: checkbox,
  })
  .superRefine((v, ctx) => {
    if (v.audience !== "all" && !v.courseId)
      ctx.addIssue({ code: "custom", path: ["courseId"], message: "Choose the course" });
    if (v.audience === "batch" && !v.batchId)
      ctx.addIssue({ code: "custom", path: ["batchId"], message: "Choose the batch" });
  })
  .transform((v) => ({
    audience: v.audience,
    courseId: v.audience === "all" ? null : v.courseId!,
    batchId: v.audience === "batch" ? v.batchId! : null,
    title: v.title,
    body: v.body,
    email: v.email,
  }));
export type NoticeInput = z.infer<typeof noticeSchema>;

/** Editing keeps the audience; only the words change. */
export const noticeEditSchema = z.object({
  title: z.string().trim().min(1, "Enter a title").max(200),
  body: z.string().trim().min(1, "Write the notice").max(10000),
});
