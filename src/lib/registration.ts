import { z } from "zod";
import { PAYMENT_CURRENCIES } from "@/lib/currency";
import { parseDateInput } from "@/lib/dates";
import { parseMoneyInput } from "@/lib/money";

/**
 * Online registration form (FR-16.1 to FR-16.7, FR-12.3). One schema per step,
 * shared by the browser (to block Next on a phone) and the server (which
 * re-checks everything on submit).
 */

export const ID_TYPES = [
  { value: "lk_nic", label: "Sri Lanka NIC", hint: "e.g. 199012345678 or 901234567V" },
  { value: "ae_eid", label: "UAE Emirates ID", hint: "e.g. 784-1990-1234567-1" },
  { value: "sa_iqama", label: "Saudi Iqama / National ID", hint: "10 digits" },
  { value: "qa_qid", label: "Qatar ID", hint: "11 digits" },
  { value: "om_civil", label: "Oman Resident Card / Civil ID", hint: "Up to 9 digits" },
  { value: "kw_civil", label: "Kuwait Civil ID", hint: "12 digits" },
  { value: "bh_cpr", label: "Bahrain CPR", hint: "9 digits" },
  { value: "passport", label: "Passport", hint: "As printed on the passport" },
  { value: "other", label: "Other", hint: "Type of ID and number" },
] as const;

export type IdType = (typeof ID_TYPES)[number]["value"];

export const WORK_STATUSES = [
  { value: "working", label: "Working" },
  { value: "studying", label: "Studying" },
  { value: "both", label: "Working and studying" },
  { value: "neither", label: "Neither at the moment" },
] as const;

export const HEARD_FROM = [
  "Facebook",
  "LinkedIn",
  "Instagram",
  "WhatsApp",
  "A friend or colleague",
  "A past ACL student",
  "Google search",
  "Other",
] as const;

export const QUALIFICATIONS = [
  "Diploma",
  "Higher National Diploma (HND)",
  "Bachelor's degree",
  "Master's degree",
  "Professional qualification (e.g. RICS, AIQS)",
  "Other",
] as const;

export const COUNTRIES = [
  "Sri Lanka",
  "United Arab Emirates",
  "Saudi Arabia",
  "Qatar",
  "Oman",
  "Kuwait",
  "Bahrain",
  "United Kingdom",
  "Australia",
  "New Zealand",
  "Canada",
  "Maldives",
  "Singapore",
  "India",
] as const;

/** Candidate time zones for mock interviews (NFR-5.4). */
export const TIME_ZONES = [
  { value: "Asia/Colombo", label: "Sri Lanka (GMT+5:30)" },
  { value: "Asia/Dubai", label: "UAE / Oman (GMT+4)" },
  { value: "Asia/Riyadh", label: "Saudi Arabia / Kuwait / Bahrain / Qatar (GMT+3)" },
  { value: "Europe/London", label: "United Kingdom" },
  { value: "Australia/Sydney", label: "Australia (Sydney / Melbourne)" },
  { value: "Australia/Perth", label: "Australia (Perth)" },
  { value: "Pacific/Auckland", label: "New Zealand" },
  { value: "America/Toronto", label: "Canada (Eastern)" },
  { value: "Asia/Singapore", label: "Singapore / Malaysia" },
  { value: "Asia/Kolkata", label: "India" },
  { value: "Indian/Maldives", label: "Maldives" },
] as const;

export const PAYMENT_METHODS = [
  "Bank transfer",
  "Cash deposit",
  "Online banking",
  "Other",
] as const;

export const DECLARATIONS = {
  detailsCorrect: "The details I have given are correct.",
  termsAccepted: "I have read and accept the terms and refund policy.",
  dataConsent:
    "I agree that ACL Academy stores my details to run the course, under Sri Lanka's Personal Data Protection Act.",
} as const;

// ---------------------------------------------------------------------------

const text = (label: string, max = 120) =>
  z
    .string({ error: `Enter your ${label}` })
    .trim()
    .min(1, `Enter your ${label}`)
    .max(max);

const optional = (max = 120) =>
  z.preprocess(
    (v) => (typeof v === "string" && v.trim() === "" ? undefined : v),
    z.string().trim().max(max).optional(),
  );

const ticked = (message: string) =>
  z.preprocess(
    (v) => v === "on" || v === "true" || v === true,
    z.literal(true, { error: message }),
  );

const optIn = z.preprocess((v) => v === "on" || v === "true" || v === true, z.boolean());

/** WhatsApp number with country code, e.g. +94 77 123 4567 (FR-16.3). */
export const whatsappSchema = z
  .string({ error: "Enter your WhatsApp number" })
  .trim()
  .regex(/^\+\d[\d\s-]{6,18}\d$/, "Start with + and your country code, e.g. +94 77 123 4567");

export const step1Schema = z.object({
  fullName: text("full name as on your ID", 120).refine(
    (v) => v.length >= 3,
    "Enter your full name",
  ),
  email: z
    .string({ error: "Enter your email" })
    .trim()
    .toLowerCase()
    .pipe(z.email("Enter a valid email address")),
  whatsapp: whatsappSchema,
  country: text("country", 60),
  city: text("city", 60),
});

export const step2Schema = z.object({
  idType: z.enum(ID_TYPES.map((t) => t.value) as [IdType, ...IdType[]], {
    error: "Choose your ID type",
  }),
  idNumber: z
    .string({ error: "Enter your ID number" })
    .trim()
    .min(3, "Enter your ID number")
    .max(40)
    .regex(/^[A-Za-z0-9 \-/]+$/, "Use letters, numbers, spaces or dashes only"),
});

const workSchema = z.object({
  workStatus: z.enum(["working", "studying", "both", "neither"], {
    error: "Tell us if you are working or studying",
  }),
  jobTitle: optional(100),
  company: optional(100),
  highestQualification: text("highest qualification", 100),
  heardFrom: text("answer", 60),
});

export const step3ClassSchema = workSchema;

export const step3MockSchema = workSchema.extend({
  targetRole: text("target role or pathway", 100),
  experienceYears: z.coerce
    .number({ error: "Enter your years of experience" })
    .int()
    .min(0)
    .max(60),
  timezone: z.enum(TIME_ZONES.map((t) => t.value) as [string, ...string[]], {
    error: "Choose your time zone",
  }),
});

const amount = z.string({ error: "Enter the amount paid" }).transform((v, ctx) => {
  const parsed = parseMoneyInput(v);
  if (parsed === null || parsed === "0.00") {
    ctx.addIssue({ code: "custom", message: "Enter the amount paid, e.g. 25,000" });
    return z.NEVER;
  }
  return parsed;
});

const paymentDate = z.string({ error: "Enter the payment date" }).transform((v, ctx) => {
  const d = parseDateInput(v);
  const tomorrow = Date.now() + 24 * 3600_000;
  if (!d || d.getTime() > tomorrow) {
    ctx.addIssue({ code: "custom", message: "Enter the date you paid" });
    return z.NEVER;
  }
  return v;
});

export const step4Schema = z.object({
  plan: z.coerce.number({ error: "Choose a payment plan" }).int().min(1).max(3),
  mockPackage: z.preprocess(
    (v) => (v === "" || v === undefined ? undefined : v),
    z.coerce.number().int().min(1).max(3).optional(),
  ),
  amountPaid: amount,
  currency: z.enum(PAYMENT_CURRENCIES, { error: "Choose the currency" }),
  paymentDate,
  paymentMethod: z.enum(PAYMENT_METHODS, { error: "Choose how you paid" }),
  bankName: text("bank name", 80),
  receiptNo: optional(60),
});

export const step5Schema = z.object({
  detailsCorrect: ticked("Confirm your details are correct"),
  termsAccepted: ticked("Accept the terms and refund policy"),
  dataConsent: ticked("Agree to how we store your details"),
  whatsappOptIn: optIn,
  newsletterOptIn: optIn,
});

export function registrationSchemas(kind: "class" | "mock") {
  return [
    step1Schema,
    step2Schema,
    kind === "mock" ? step3MockSchema : step3ClassSchema,
    step4Schema,
    step5Schema,
  ] as const;
}

export const STEP_TITLES = [
  "Course & details",
  "Identity",
  "Work, study & course",
  "Payment & receipt",
  "Confirm & submit",
] as const;

export type RegistrationAnswers = z.output<typeof step1Schema> &
  z.output<typeof step2Schema> &
  z.output<typeof workSchema> &
  Partial<Pick<z.output<typeof step3MockSchema>, "targetRole" | "experienceYears" | "timezone">> &
  z.output<typeof step4Schema> &
  z.output<typeof step5Schema>;

/** "QS Practice" + "B12" -> path segments for /register/[course]/[batch]. */
export function slugify(text: string): string {
  return text
    .normalize("NFKD")
    .toLowerCase()
    .replace(/[^a-z0-9]+/g, "-")
    .replace(/^-+|-+$/g, "");
}

/** The applicant's sending-file limits (FR-16.6, FR-12.3). */
export const RECEIPT_FILES = { min: 1, max: 3 } as const;
export const CV_FILES = { min: 1, max: 1 } as const;
export const CASE_STUDY_FILES = { min: 0, max: 3 } as const;
