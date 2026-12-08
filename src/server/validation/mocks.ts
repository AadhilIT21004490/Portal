import { z } from "zod";
import { colomboDateTime } from "@/lib/dates";
import { MOCK_STATUSES, VERDICTS } from "@/lib/mocks";

/**
 * Mock interview and assessment forms (FR-10.3, FR-10.7, FR-11.1 to FR-11.3).
 * Pure and unit tested; the services repeat the checks that need the database.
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
const httpsLink = (message: string) =>
  z.preprocess(blank, z.string().trim().max(1000).refine(isHttps, message).optional());

/** A mock's date and time (Sri Lanka), type, interviewer, status, Teams link and notes (FR-10.3). */
export const mockSchema = z
  .object({
    date: z.string({ error: "Pick the date" }),
    time: z.string({ error: "Enter the time" }),
    kind: optionalText(120),
    interviewer: optionalText(120),
    status: z.enum(MOCK_STATUSES, { error: "Pick a status" }),
    teamsLink: httpsLink("Paste the full Teams link, starting with https://"),
    notes: optionalText(4000),
    notify: checkbox,
  })
  .transform((v, ctx) => {
    const startsAt = colomboDateTime(v.date, v.time);
    if (!startsAt) {
      ctx.addIssue({ code: "custom", path: ["date"], message: "Enter a valid date and time" });
      return z.NEVER;
    }
    return {
      kind: v.kind,
      interviewer: v.interviewer,
      status: v.status,
      teamsLink: v.teamsLink,
      notes: v.notes,
      notify: v.notify,
      startsAt,
    };
  });
export type MockInput = z.infer<typeof mockSchema>;

const score = (label: string) =>
  z.coerce
    .number({ error: `Score ${label} from 1 to 10` })
    .int(`Score ${label} in whole numbers`)
    .min(1, `Score ${label} from 1 to 10`)
    .max(10, `Score ${label} from 1 to 10`);

/** Score sheet: five criteria 1 to 10, comments, recommendation, share toggle (FR-10.7). */
export const scoreSchema = z.object({
  technical: score("technical QS knowledge"),
  measurement: score("measurement & BOQ"),
  commercial: score("contracts & commercial"),
  communication: score("communication"),
  confidence: score("confidence & presentation"),
  strengths: optionalText(4000),
  improve: optionalText(4000),
  verdict: z.preprocess(blank, z.enum(VERDICTS).optional()),
  published: checkbox,
});
export type ScoreInput = z.infer<typeof scoreSchema>;

/** A module assessment (FR-11.1). Due date is a calendar day (YYYY-MM-DD). */
export const assessmentSchema = z.object({
  title: z.string().trim().min(1, "Enter a title").max(200),
  instructions: optionalText(10000),
  dueDate: z.preprocess(
    blank,
    z
      .string()
      .regex(/^\d{4}-\d{2}-\d{2}$/, "Pick a valid date")
      .optional(),
  ),
  totalMarks: z.coerce
    .number({ error: "Enter the total marks" })
    .int("Total marks must be a whole number")
    .min(1, "Total marks must be 1 to 1000")
    .max(1000, "Total marks must be 1 to 1000"),
  onlineLink: httpsLink("Paste the full form link, starting with https://"),
});
export type AssessmentInput = z.infer<typeof assessmentSchema>;

/** A mark (up to 2 decimals) and feedback (FR-11.3). The service checks it against the total. */
export const markSchema = z.object({
  mark: z
    .string({ error: "Enter the mark" })
    .trim()
    .regex(/^\d{1,4}(\.\d{1,2})?$/, "Enter the mark as a number, e.g. 72 or 72.5"),
  feedback: optionalText(10000),
});
export type MarkInput = z.infer<typeof markSchema>;

/** A student's submission: files uploaded under a draft key, and a note (FR-11.2, FR-15.9). */
export const studentSubmissionSchema = z.object({
  note: optionalText(2000),
  draftKey: z.uuid("Upload not ready: reload the page and try again"),
});
export type StudentSubmissionInput = z.infer<typeof studentSubmissionSchema>;

/** Work ACL received by email or WhatsApp, added as a new version (FR-11.3). */
export const receivedWorkSchema = z.object({
  note: optionalText(2000),
});
