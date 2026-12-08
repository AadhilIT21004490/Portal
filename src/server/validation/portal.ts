import { z } from "zod";
import { TIME_ZONES, whatsappSchema } from "@/lib/registration";

/** FR-15.10: what a student may change themselves: phone (WhatsApp) and location. Pure; unit tested. */

const optionalText = (max: number) =>
  z.preprocess(
    (v) => (typeof v === "string" && v.trim() === "" ? undefined : v),
    z.string().trim().max(max).optional(),
  );

export const myContactSchema = z.object({
  whatsapp: whatsappSchema,
  country: optionalText(60),
  city: optionalText(60),
  timezone: z.preprocess(
    (v) => (v === "" ? undefined : v),
    z.enum(TIME_ZONES.map((t) => t.value) as [string, ...string[]]).optional(),
  ),
});

export type MyContactInput = z.infer<typeof myContactSchema>;
