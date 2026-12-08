-- Phase 7: give every live batch of a course with assessments its six module
-- assessments (FR-11.1). New batches get them when they are created.
INSERT INTO "assessments" ("id", "batch_id", "module_no", "title", "total_marks", "created_at", "updated_at")
SELECT gen_random_uuid(), b."id", n,
       COALESCE(NULLIF(btrim(c."module_names"[n]), ''), 'Module ' || n),
       100, now(), now()
FROM "batches" b
JOIN "courses" c ON c."id" = b."course_id"
CROSS JOIN generate_series(1, 6) AS n
WHERE c."has_assessments" AND c."grouping" = 'batch'
  AND b."archived_at" IS NULL AND c."archived_at" IS NULL
  AND NOT EXISTS (
    SELECT 1 FROM "assessments" a
    WHERE a."batch_id" = b."id" AND a."module_no" = n AND a."archived_at" IS NULL
  );
