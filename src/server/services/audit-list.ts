import "server-only";
import type { Prisma } from "@/generated/prisma/client";

/** Audit entries by record type and search text: who did it, the action, or the record (NFR-7.1). */
export function auditWhere(entity: string | undefined, q: string): Prisma.AuditLogWhereInput {
  return {
    ...(entity ? { entity } : {}),
    ...(q
      ? {
          OR: [
            { actor: { name: { contains: q, mode: "insensitive" } } },
            { actor: { email: { contains: q.toLowerCase() } } },
            // Actions are stored as "sign_in_failed" and shown as "sign in failed".
            { action: { contains: q.replace(/\s+/g, "_"), mode: "insensitive" } },
            { entity: { contains: q, mode: "insensitive" } },
            { entityId: q },
            { ip: q },
          ],
        }
      : {}),
  };
}
