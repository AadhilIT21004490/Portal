/**
 * Prepare a record for the audit log (NFR-7.1): drop secrets, turn Decimal and
 * Date into strings so the JSONB column stores exact values.
 */
const SECRET_FIELDS = new Set(["passwordHash", "totpSecret", "tokenHash"]);

export function toAuditJson(record: unknown): unknown {
  if (record === null || record === undefined) return null;
  const json = JSON.parse(JSON.stringify(record)) as unknown;
  return strip(json);
}

function strip(value: unknown): unknown {
  if (Array.isArray(value)) return value.map(strip);
  if (value && typeof value === "object") {
    const out: Record<string, unknown> = {};
    for (const [k, v] of Object.entries(value)) {
      out[k] = SECRET_FIELDS.has(k) ? (v === null ? null : "[redacted]") : strip(v);
    }
    return out;
  }
  return value;
}

/** Keep only the fields that changed, for compact before/after entries. */
export function changedFields(
  before: Record<string, unknown> | null,
  after: Record<string, unknown> | null,
): { before: Record<string, unknown> | null; after: Record<string, unknown> | null } {
  if (!before || !after) return { before, after };
  const b: Record<string, unknown> = {};
  const a: Record<string, unknown> = {};
  for (const key of new Set([...Object.keys(before), ...Object.keys(after)])) {
    if (key === "updatedAt") continue;
    if (JSON.stringify(before[key]) !== JSON.stringify(after[key])) {
      b[key] = before[key];
      a[key] = after[key];
    }
  }
  return { before: b, after: a };
}
