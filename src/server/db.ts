import "server-only";
import { PrismaPg } from "@prisma/adapter-pg";
import { Prisma, PrismaClient } from "@/generated/prisma/client";
import { changedFields, toAuditJson } from "@/server/audit/redact";

/**
 * Database access. Only code in src/server touches it (B3 architecture rules).
 *
 * - `prisma`: base client. Hard deletes are blocked on every model except
 *   disposable rows (NFR-5.3). Use it for reads and for system writes that log
 *   their own audit entries (sign-in, rate limits).
 * - `dbAs(actor)`: the same client, but creates and updates on audited models
 *   also write an audit_log row (FR-7.8, NFR-7.1). The guards in
 *   src/server/auth/guards.ts hand this out as `ctx.db`.
 */

/** Models whose writes are audited (FR-7.8, NFR-7.1). Later phases add Refund, Expense. */
export const AUDITED_MODELS = new Set<string>([
  "User",
  "Setting",
  "ExchangeRate",
  "File",
  "Course",
  "SyllabusItem",
  "Batch",
  "Registration",
  "Student",
  "Enrolment",
  "Instalment",
  "Payment",
  "Refund",
  "ClassSession",
  "Notice",
  "Mock",
  "MockScore",
  "Assessment",
  "Submission",
  "Expense",
]);

/** Rows that may be removed outright: they hold no business data. */
const DELETABLE_MODELS = new Set<string>(["RateLimit"]);

function createBaseClient() {
  // NFR-2.2: pg defaults to 10 connections, too few for 100 users. Supabase's
  // transaction pooler (port 6543) multiplexes these onto its own pool.
  const adapter = new PrismaPg({
    connectionString: process.env.DATABASE_URL,
    max: Number(process.env.DATABASE_POOL_MAX ?? 20),
    idleTimeoutMillis: 30_000,
  });
  const client = new PrismaClient({ adapter });
  return client.$extends({
    name: "no-hard-delete",
    query: {
      $allModels: {
        async $allOperations({ model, operation, args, query }) {
          if (
            (operation === "delete" || operation === "deleteMany") &&
            !DELETABLE_MODELS.has(model)
          ) {
            throw new Error(
              `Hard delete of ${model} is not allowed; set archivedAt instead (NFR-5.3)`,
            );
          }
          return query(args);
        },
      },
    },
  });
}

type BaseClient = ReturnType<typeof createBaseClient>;

const globalForDb = globalThis as unknown as { prisma?: BaseClient };
export const prisma: BaseClient = globalForDb.prisma ?? createBaseClient();
if (process.env.NODE_ENV !== "production") globalForDb.prisma = prisma;

export interface AuditActor {
  userId: string | null;
  ip: string | null;
}

/** Write one audit entry directly, for events that are not plain row changes (sign-in, upload). */
export async function writeAudit(
  actor: AuditActor,
  entry: {
    action: string;
    entity: string;
    entityId?: string | null;
    before?: unknown;
    after?: unknown;
  },
) {
  await prisma.auditLog.create({
    data: {
      actorId: actor.userId,
      ip: actor.ip,
      action: entry.action,
      entity: entry.entity,
      entityId: entry.entityId ?? null,
      before: (toAuditJson(entry.before) ?? Prisma.JsonNull) as Prisma.InputJsonValue,
      after: (toAuditJson(entry.after) ?? Prisma.JsonNull) as Prisma.InputJsonValue,
    },
  });
}

function delegate(model: string) {
  const key = model.charAt(0).toLowerCase() + model.slice(1);
  return (prisma as unknown as Record<string, { findUnique: (a: unknown) => Promise<unknown> }>)[
    key
  ]!;
}

/**
 * Client bound to an actor. Note: audit rows are written on the base client, so
 * inside an interactive transaction that rolls back the audit row remains and
 * records the attempted change.
 */
export function dbAs(actor: AuditActor) {
  return prisma.$extends({
    name: "audit",
    query: {
      $allModels: {
        async $allOperations({ model, operation, args, query }) {
          if (!AUDITED_MODELS.has(model)) return query(args);
          const a = args as { where?: unknown; data?: unknown };

          if (operation === "create") {
            const result = (await query(args)) as { id?: string };
            await writeAudit(actor, {
              action: "create",
              entity: model,
              entityId: result.id,
              after: result,
            });
            return result;
          }

          if (operation === "update" || operation === "upsert") {
            const before = (await delegate(model).findUnique({ where: a.where })) as Record<
              string,
              unknown
            > | null;
            const result = (await query(args)) as Record<string, unknown> & { id?: string };
            const diff = changedFields(
              toAuditJson(before) as Record<string, unknown> | null,
              toAuditJson(result) as Record<string, unknown>,
            );
            const archived = before && !before.archivedAt && result.archivedAt;
            const restored = before && before.archivedAt && !result.archivedAt;
            const action = !before
              ? "create"
              : archived
                ? "archive"
                : restored
                  ? "restore"
                  : "update";
            if (action === "create" || Object.keys(diff.after ?? {}).length > 0) {
              await writeAudit(actor, {
                action,
                entity: model,
                entityId: result.id ?? null,
                before: action === "create" ? null : diff.before,
                after: action === "create" ? result : diff.after,
              });
            }
            return result;
          }

          if (operation === "updateMany" || operation === "createMany") {
            const result = await query(args);
            await writeAudit(actor, {
              action: operation,
              entity: model,
              before: a.where ?? null,
              after: { data: a.data, result },
            });
            return result;
          }

          return query(args);
        },
      },
    },
  });
}

export type Db = ReturnType<typeof dbAs>;

/** True for a unique-index violation (e.g. a duplicate course code that slipped past the check). */
/**
 * Interactive transactions: every audited write adds an audit row, and the
 * database is a remote pooler, so the 5 s Prisma default is too tight.
 */
export const TX_OPTIONS = { maxWait: 10_000, timeout: 30_000 } as const;

export function isUniqueViolation(e: unknown): boolean {
  return e instanceof Prisma.PrismaClientKnownRequestError && e.code === "P2002";
}
