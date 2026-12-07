-- CreateEnum
CREATE TYPE "course_grouping" AS ENUM ('batch', 'session');

-- CreateEnum
CREATE TYPE "course_type" AS ENUM ('standard', 'mock_interview');

-- CreateEnum
CREATE TYPE "batch_status" AS ENUM ('upcoming', 'running', 'completed');

-- CreateTable
CREATE TABLE "courses" (
    "id" UUID NOT NULL,
    "name" TEXT NOT NULL,
    "code" TEXT NOT NULL,
    "description" TEXT,
    "currency" VARCHAR(3) NOT NULL,
    "default_fee" DECIMAL(14,2) NOT NULL,
    "default_plan" INTEGER NOT NULL DEFAULT 1,
    "plans_allowed" INTEGER[] DEFAULT ARRAY[1]::INTEGER[],
    "grouping" "course_grouping" NOT NULL,
    "type" "course_type" NOT NULL DEFAULT 'standard',
    "colour" TEXT NOT NULL,
    "has_assessments" BOOLEAN NOT NULL DEFAULT false,
    "module_names" TEXT[] DEFAULT ARRAY[]::TEXT[],
    "mock_prices" JSONB,
    "created_at" TIMESTAMPTZ(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updated_at" TIMESTAMPTZ(3) NOT NULL,
    "archived_at" TIMESTAMPTZ(3),

    CONSTRAINT "courses_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "syllabus_items" (
    "id" UUID NOT NULL,
    "course_id" UUID NOT NULL,
    "number" INTEGER NOT NULL,
    "topic" TEXT NOT NULL,
    "created_at" TIMESTAMPTZ(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updated_at" TIMESTAMPTZ(3) NOT NULL,
    "archived_at" TIMESTAMPTZ(3),

    CONSTRAINT "syllabus_items_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "batches" (
    "id" UUID NOT NULL,
    "course_id" UUID NOT NULL,
    "code" TEXT NOT NULL,
    "start_date" DATE,
    "end_date" DATE,
    "total_classes" INTEGER,
    "status" "batch_status" NOT NULL DEFAULT 'upcoming',
    "class_days" TEXT[] DEFAULT ARRAY[]::TEXT[],
    "class_start_time" VARCHAR(5),
    "class_end_time" VARCHAR(5),
    "fee" DECIMAL(14,2),
    "default_plan" INTEGER,
    "whatsapp_group_url" TEXT,
    "created_at" TIMESTAMPTZ(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updated_at" TIMESTAMPTZ(3) NOT NULL,
    "archived_at" TIMESTAMPTZ(3),

    CONSTRAINT "batches_pkey" PRIMARY KEY ("id")
);

-- CreateIndex
CREATE INDEX "syllabus_items_course_id_idx" ON "syllabus_items"("course_id");

-- CreateIndex
CREATE INDEX "batches_course_id_idx" ON "batches"("course_id");

-- AddForeignKey
ALTER TABLE "syllabus_items" ADD CONSTRAINT "syllabus_items_course_id_fkey" FOREIGN KEY ("course_id") REFERENCES "courses"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "batches" ADD CONSTRAINT "batches_course_id_fkey" FOREIGN KEY ("course_id") REFERENCES "courses"("id") ON DELETE RESTRICT ON UPDATE CASCADE;


-- ---------------------------------------------------------------------------
-- Hand-written constraints (NFR-5.3): Prisma cannot express these.
-- ---------------------------------------------------------------------------

ALTER TABLE "courses"
  ALTER COLUMN "plans_allowed" SET NOT NULL,
  ALTER COLUMN "module_names" SET NOT NULL,
  ADD CONSTRAINT "courses_code_format" CHECK ("code" ~ '^[A-Z0-9][A-Z0-9-]{0,11}$'),
  ADD CONSTRAINT "courses_currency_format" CHECK ("currency" ~ '^[A-Z]{3}$'),
  ADD CONSTRAINT "courses_fee_positive" CHECK ("default_fee" >= 0),
  ADD CONSTRAINT "courses_default_plan" CHECK ("default_plan" BETWEEN 1 AND 3),
  ADD CONSTRAINT "courses_plans_allowed" CHECK (
    cardinality("plans_allowed") BETWEEN 1 AND 3
    AND "plans_allowed" <@ ARRAY[1, 2, 3]
    AND "default_plan" = ANY ("plans_allowed")
  ),
  ADD CONSTRAINT "courses_grouping_type" CHECK (
    ("type" = 'mock_interview') = ("grouping" = 'session')
  ),
  ADD CONSTRAINT "courses_modules" CHECK (
    ("has_assessments" AND cardinality("module_names") = 6)
    OR (NOT "has_assessments" AND cardinality("module_names") = 0)
  ),
  ADD CONSTRAINT "courses_mock_prices" CHECK (
    ("type" = 'mock_interview') = ("mock_prices" IS NOT NULL)
  );

-- Codes are unique among live courses; an archived course frees its code.
CREATE UNIQUE INDEX "courses_code_live_key" ON "courses" ("code") WHERE "archived_at" IS NULL;

ALTER TABLE "syllabus_items"
  ADD CONSTRAINT "syllabus_items_number_positive" CHECK ("number" BETWEEN 1 AND 500),
  ADD CONSTRAINT "syllabus_items_topic_present" CHECK (length(btrim("topic")) > 0);

CREATE UNIQUE INDEX "syllabus_items_course_number_live_key"
  ON "syllabus_items" ("course_id", "number") WHERE "archived_at" IS NULL;

ALTER TABLE "batches"
  ALTER COLUMN "class_days" SET NOT NULL,
  ADD CONSTRAINT "batches_code_present" CHECK (length(btrim("code")) > 0),
  ADD CONSTRAINT "batches_dates_order" CHECK (
    "start_date" IS NULL OR "end_date" IS NULL OR "end_date" >= "start_date"
  ),
  ADD CONSTRAINT "batches_total_classes" CHECK ("total_classes" IS NULL OR "total_classes" BETWEEN 1 AND 500),
  ADD CONSTRAINT "batches_class_days" CHECK (
    "class_days" <@ ARRAY['Mon', 'Tue', 'Wed', 'Thu', 'Fri', 'Sat', 'Sun']
  ),
  ADD CONSTRAINT "batches_class_times" CHECK (
    ("class_start_time" IS NULL OR "class_start_time" ~ '^([01][0-9]|2[0-3]):[0-5][0-9]$')
    AND ("class_end_time" IS NULL OR "class_end_time" ~ '^([01][0-9]|2[0-3]):[0-5][0-9]$')
  ),
  ADD CONSTRAINT "batches_fee_positive" CHECK ("fee" IS NULL OR "fee" >= 0),
  ADD CONSTRAINT "batches_default_plan" CHECK ("default_plan" IS NULL OR "default_plan" BETWEEN 1 AND 3),
  ADD CONSTRAINT "batches_whatsapp_url" CHECK (
    "whatsapp_group_url" IS NULL OR "whatsapp_group_url" ~ '^https://'
  );

CREATE UNIQUE INDEX "batches_course_code_live_key"
  ON "batches" ("course_id", lower("code")) WHERE "archived_at" IS NULL;

-- Supabase Data API stays closed (see 20261208000000_enable_rls).
ALTER TABLE "courses" ENABLE ROW LEVEL SECURITY;
ALTER TABLE "syllabus_items" ENABLE ROW LEVEL SECURITY;
ALTER TABLE "batches" ENABLE ROW LEVEL SECURITY;
