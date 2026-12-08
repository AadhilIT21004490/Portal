
-- CreateEnum
CREATE TYPE "NoticeAudience" AS ENUM ('all', 'course', 'batch');

-- CreateTable
CREATE TABLE "classes" (
    "id" UUID NOT NULL,
    "batch_id" UUID NOT NULL,
    "number" INTEGER NOT NULL,
    "topic" TEXT,
    "syllabus_item_id" UUID,
    "starts_at" TIMESTAMPTZ(3),
    "ends_at" TIMESTAMPTZ(3),
    "meeting_link" TEXT,
    "lecturer" TEXT,
    "notes" TEXT,
    "links" TEXT[] DEFAULT ARRAY[]::TEXT[],
    "rescheduled_at" TIMESTAMPTZ(3),
    "created_at" TIMESTAMPTZ(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updated_at" TIMESTAMPTZ(3) NOT NULL,
    "archived_at" TIMESTAMPTZ(3),

    CONSTRAINT "classes_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "notices" (
    "id" UUID NOT NULL,
    "audience" "NoticeAudience" NOT NULL,
    "course_id" UUID,
    "batch_id" UUID,
    "title" TEXT NOT NULL,
    "body" TEXT NOT NULL,
    "email_requested" BOOLEAN NOT NULL DEFAULT false,
    "emailed_at" TIMESTAMPTZ(3),
    "email_count" INTEGER,
    "posted_by" UUID,
    "created_at" TIMESTAMPTZ(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updated_at" TIMESTAMPTZ(3) NOT NULL,
    "archived_at" TIMESTAMPTZ(3),

    CONSTRAINT "notices_pkey" PRIMARY KEY ("id")
);

-- CreateIndex
CREATE INDEX "classes_batch_id_idx" ON "classes"("batch_id");

-- CreateIndex
CREATE INDEX "notices_course_id_idx" ON "notices"("course_id");

-- CreateIndex
CREATE INDEX "notices_batch_id_idx" ON "notices"("batch_id");

-- AddForeignKey
ALTER TABLE "classes" ADD CONSTRAINT "classes_batch_id_fkey" FOREIGN KEY ("batch_id") REFERENCES "batches"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "classes" ADD CONSTRAINT "classes_syllabus_item_id_fkey" FOREIGN KEY ("syllabus_item_id") REFERENCES "syllabus_items"("id") ON DELETE SET NULL ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "notices" ADD CONSTRAINT "notices_course_id_fkey" FOREIGN KEY ("course_id") REFERENCES "courses"("id") ON DELETE SET NULL ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "notices" ADD CONSTRAINT "notices_batch_id_fkey" FOREIGN KEY ("batch_id") REFERENCES "batches"("id") ON DELETE SET NULL ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "notices" ADD CONSTRAINT "notices_posted_by_fkey" FOREIGN KEY ("posted_by") REFERENCES "users"("id") ON DELETE SET NULL ON UPDATE CASCADE;


-- Hand-written (Phase 5) ---------------------------------------------------

-- One live class per number in a batch (FR-5.1).
CREATE UNIQUE INDEX "classes_batch_number_live" ON "classes" ("batch_id", "number") WHERE "archived_at" IS NULL;
ALTER TABLE "classes" ADD CONSTRAINT "classes_number_range" CHECK ("number" BETWEEN 1 AND 500);
ALTER TABLE "classes" ADD CONSTRAINT "classes_ends_after_start" CHECK ("ends_at" IS NULL OR ("starts_at" IS NOT NULL AND "ends_at" > "starts_at"));

-- all: no course or batch; course: course only; batch: batch and its course (FR-9.1).
ALTER TABLE "notices" ADD CONSTRAINT "notices_audience_target" CHECK (
  ("audience" = 'all' AND "course_id" IS NULL AND "batch_id" IS NULL) OR
  ("audience" = 'course' AND "course_id" IS NOT NULL AND "batch_id" IS NULL) OR
  ("audience" = 'batch' AND "course_id" IS NOT NULL AND "batch_id" IS NOT NULL)
);
ALTER TABLE "notices" ADD CONSTRAINT "notices_title_length" CHECK (char_length("title") BETWEEN 1 AND 200);
ALTER TABLE "notices" ADD CONSTRAINT "notices_body_length" CHECK (char_length("body") BETWEEN 1 AND 10000);
CREATE INDEX "notices_created_at_idx" ON "notices" ("created_at" DESC) WHERE "archived_at" IS NULL;

ALTER TABLE "classes" ENABLE ROW LEVEL SECURITY;
ALTER TABLE "notices" ENABLE ROW LEVEL SECURITY;
