import "server-only";
import { notFound } from "next/navigation";
import { requireStudent } from "@/server/auth/guards";
import { portalData, studentIdForUser } from "@/server/services/portal";

/** The signed-in student's own portal data (FR-1.3): never another student's. */
export async function loadMyPortal() {
  const ctx = await requireStudent();
  const studentId = await studentIdForUser(ctx.user.id);
  const data = studentId ? await portalData(studentId) : null;
  if (!data) notFound();
  return { ctx, data };
}
