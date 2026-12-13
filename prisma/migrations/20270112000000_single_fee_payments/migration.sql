-- FR-7.1 (changed): no payment plans. A student pays any amount, any number of
-- times, towards one course fee; whatever is left is the balance due. Each
-- enrolment keeps one "Course fee" instalment row, which carries the due date
-- and the reminder stamps.

-- Batches: one fee due date. Keep the last of the old dates (the final payment).
ALTER TABLE "batches" DROP CONSTRAINT IF EXISTS "batches_due_dates_order";
ALTER TABLE "batches" DROP CONSTRAINT IF EXISTS "batches_default_plan";
UPDATE "batches"
   SET "first_due_date" = COALESCE("final_due_date", "second_due_date", "first_due_date");
ALTER TABLE "batches" RENAME COLUMN "first_due_date" TO "fee_due_date";
ALTER TABLE "batches"
  DROP COLUMN "second_due_date",
  DROP COLUMN "final_due_date",
  DROP COLUMN "default_plan";

-- Courses: no plans to allow.
ALTER TABLE "courses" DROP CONSTRAINT IF EXISTS "courses_plans_allowed";
ALTER TABLE "courses" DROP CONSTRAINT IF EXISTS "courses_default_plan";
ALTER TABLE "courses" DROP COLUMN "plans_allowed", DROP COLUMN "default_plan";

-- Enrolments on a 2- or 3-payment plan: archive all but the last live
-- instalment, which becomes the one "Course fee" row for the whole net fee.
-- It keeps its due date (the final one) and its reminder stamps.
UPDATE "instalments" i
   SET "archived_at" = now()
 WHERE i."archived_at" IS NULL
   AND i."number" < (SELECT MAX(j."number") FROM "instalments" j
                      WHERE j."enrolment_id" = i."enrolment_id" AND j."archived_at" IS NULL);

UPDATE "instalments" i
   SET "number" = 1,
       "label" = 'Course fee',
       "amount" = GREATEST(e."fee" - e."discount_amount", 0)
  FROM "enrolments" e
 WHERE e."id" = i."enrolment_id" AND i."archived_at" IS NULL;

ALTER TABLE "enrolments" DROP CONSTRAINT IF EXISTS "enrolments_plan";
ALTER TABLE "enrolments" DROP COLUMN "plan";

-- Payments no longer name an instalment.
ALTER TABLE "payments" DROP CONSTRAINT IF EXISTS "payments_instalment_no";
ALTER TABLE "payments" DROP COLUMN "instalment_no";
