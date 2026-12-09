import { z } from "zod";

/** NFR-1.2: at least 8 characters. 128 max stops very long inputs being hashed. */
export const passwordSchema = z
  .string()
  .min(8, "Use at least 8 characters")
  .max(128, "Use 128 characters or fewer");

export const newPasswordSchema = z
  .object({ password: passwordSchema, confirm: z.string() })
  .refine((v) => v.password === v.confirm, {
    message: "Passwords do not match",
    path: ["confirm"],
  });

/** Sign-in form fields (NFR-1.6). Lengths only: wrong values are judged by verifyCredentials. */
export const credentialsSchema = z.object({
  email: z.string().trim().min(1).max(254),
  password: z.string().min(1).max(128),
  code: z
    .string()
    .max(10)
    .optional()
    .transform((c) => c?.replace(/\s/g, "")),
});
