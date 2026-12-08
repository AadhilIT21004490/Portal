import "server-only";
import { z } from "zod";

/**
 * Server environment (NFR-1.8: secrets only in env vars).
 * Read lazily so `next build` works without secrets; each feature calls the
 * getter it needs and fails loudly if its variables are missing.
 */
const schema = z.object({
  DATABASE_URL: z.string().min(1),
  AUTH_SECRET: z.string().min(32),
  /** base64 of 32 random bytes; encrypts TOTP secrets. */
  AUTH_ENCRYPTION_KEY: z.string().min(40),
  APP_URL: z.url().default("http://localhost:3000"),
  EMAIL_FROM: z.string().default("ACL Academy <admin@aclacademysl.com>"),
  ADMIN_NOTIFY_EMAIL: z.email().default("admin@aclacademysl.com"),
  RESEND_API_KEY: z.string().optional(),
  /** Vercel Cron sends it as a Bearer token; at least 16 characters. */
  CRON_SECRET: z.string().min(16).optional(),
  S3_ENDPOINT: z.string().optional(),
  S3_REGION: z.string().default("auto"),
  S3_BUCKET: z.string().optional(),
  S3_ACCESS_KEY_ID: z.string().optional(),
  S3_SECRET_ACCESS_KEY: z.string().optional(),
  S3_FORCE_PATH_STYLE: z
    .enum(["true", "false"])
    .default("false")
    .transform((v) => v === "true"),
});

export type ServerEnv = z.infer<typeof schema>;

let cached: ServerEnv | undefined;

export function env(): ServerEnv {
  if (!cached) {
    const parsed = schema.safeParse(process.env);
    if (!parsed.success) {
      const missing = parsed.error.issues.map((i) => i.path.join(".")).join(", ");
      throw new Error(`Invalid server environment: ${missing}. See .env.example.`);
    }
    cached = parsed.data;
  }
  return cached;
}
