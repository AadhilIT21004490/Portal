import "server-only";
import { after } from "next/server";

/**
 * Run work after the response is sent (emails to a whole batch), so the admin
 * is not kept waiting. Outside a request (scripts) it runs straight away.
 * Errors are logged, never thrown: the record they follow is already saved.
 */
export function later(label: string, fn: () => Promise<void>) {
  const run = () =>
    fn().catch((e) => {
      console.error(`[background] ${label} failed`, e);
    });
  try {
    after(run);
  } catch {
    void run();
  }
}
