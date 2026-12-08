import "server-only";
import { headers } from "next/headers";
import { ipFromHeaders } from "./request-ip";

/** The caller's IP in a Server Action or Route Handler (rate limits, audit log). */
export async function clientIp(): Promise<string | null> {
  return ipFromHeaders(await headers());
}
