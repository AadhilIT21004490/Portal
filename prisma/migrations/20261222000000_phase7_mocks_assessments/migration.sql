-- CreateEnum
CREATE TYPE "mock_status" AS ENUM ('scheduled', 'completed', 'cancelled', 'no_show');

-- CreateEnum
CREATE TYPE "mock_verdict" AS ENUM ('interview_ready', 'nearly_ready', 'needs_practice');

-- CreateTable
CREATE TABLE "mocks" (
    "id" UUID NOT NULL,
    "enrolment_id" UUID NOT NULL,
    "number" INTEGER NOT NULL,
    "kind" TEXT,
    "interviewer" TEXT,
    "starts_at" TIMESTAMPTZ(3),
    "teams_link" TEXT,
    "status" "mock_status" NOT NULL DEFAULT 'scheduled',
    "notes" TEXT,
    "report_sent_at" TIMESTAMPTZ(3),
    "created_at" TIMESTAMPTZ(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updated_at" TIMESTAMPTZ(3) NOT NULL,
    "archived_at" TIMESTAMPTZ(3),

    CONSTRAINT "mocks_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "mock_scores" (
    "id" UUID NOT NULL,
    "mock_id" UUID NOT NULL,
    "technical" INTEGER NOT NULL,
    "measurement" INTEGER NOT NULL,
    "commercial" INTEGER NOT NULL,
    "communication" INTEGER NOT NULL,
    "confidence" INTEGER NOT NULL,
    "strengths" TEXT,
    "improve" TEXT,
    "verdict" "mock_verdict",
    "published" BOOLEAN NOT NULL DEFAULT false,
    "created_at" TIMESTAMPTZ(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updated_at" TIMESTAMPTZ(3) NOT NULL,
    "archived_at" TIMESTAMPTZ(3),

    CONSTRAINT "mock_scores_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "assessments" (
    "id" UUID NOT NULL,
    "batch_id" UUID NOT NULL,
    "module_no" INTEGER NOT NULL,
    "title" TEXT NOT NULL,
    "instructions" TEXT,
    "due_date" DATE,
    "total_marks" INTEGER NOT NULL DEFAULT 100,
    "online_link" TEXT,
    "created_at" TIMESTAMPTZ(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updated_at" TIMESTAMPTZ(3) NOT NULL,
    "archived_at" TIMESTAMPTZ(3),

    CONSTRAINT "assessments_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "submissions" (
    "id" UUID NOT NULL,
    "assessment_id" UUID NOT NULL,
    "enrolment_id" UUID NOT NULL,
    "version" INTEGER NOT NULL,
    "submitted_at" TIMESTAMPTZ(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "note" TEXT,
    "submitted_by" UUID,
    "mark" DECIMAL(7,2),
    "feedback" TEXT,
    "marked_at" TIMESTAMPTZ(3),
    "marked_by" UUID,
    "created_at" TIMESTAMPTZ(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updated_at" TIMESTAMPTZ(3) NOT NULL,
    "archived_at" TIMESTAMPTZ(3),

    CONSTRAINT "submissions_pkey" PRIMARY KEY ("id")
);

-- CreateIndex
CREATE INDEX "mocks_enrolment_id_idx" ON "mocks"("enrolment_id");

-- CreateIndex
CREATE INDEX "mocks_starts_at_idx" ON "mocks"("starts_at");

-- CreateIndex
CREATE UNIQUE INDEX "mock_scores_mock_id_key" ON "mock_scores"("mock_id");

-- CreateIndex
CREATE INDEX "assessments_batch_id_idx" ON "assessments"("batch_id");

-- CreateIndex
CREATE INDEX "submissions_enrolment_id_idx" ON "submissions"("enrolment_id");

-- CreateIndex
CREATE UNIQUE INDEX "submissions_assessment_id_enrolment_id_version_key" ON "submissions"("assessment_id", "enrolment_id", "version");

-- AddForeignKey
ALTER TABLE "mocks" ADD CONSTRAINT "mocks_enrolment_id_fkey" FOREIGN KEY ("enrolment_id") REFERENCES "enrolments"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "mock_scores" ADD CONSTRAINT "mock_scores_mock_id_fkey" FOREIGN KEY ("mock_id") REFERENCES "mocks"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "assessments" ADD CONSTRAINT "assessments_batch_id_fkey" FOREIGN KEY ("batch_id") REFERENCES "batches"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "submissions" ADD CONSTRAINT "submissions_assessment_id_fkey" FOREIGN KEY ("assessment_id") REFERENCES "assessments"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "submissions" ADD CONSTRAINT "submissions_enrolment_id_fkey" FOREIGN KEY ("enrolment_id") REFERENCES "enrolments"("id") ON DELETE RESTRICT ON UPDATE CASCADE;



-- Hand-written (Phase 7) ---------------------------------------------------

-- Mocks 1 to 3, one live mock per number per enrolment (FR-10.3, B5).
CREATE UNIQUE INDEX "mocks_enrolment_number_live" ON "mocks" ("enrolment_id", "number") WHERE "archived_at" IS NULL;
ALTER TABLE "mocks" ADD CONSTRAINT "mocks_number_range" CHECK ("number" BETWEEN 1 AND 3);

-- Five criteria scored 1 to 10 (FR-10.7).
ALTER TABLE "mock_scores" ADD CONSTRAINT "mock_scores_range" CHECK (
  "technical" BETWEEN 1 AND 10 AND "measurement" BETWEEN 1 AND 10 AND
  "commercial" BETWEEN 1 AND 10 AND "communication" BETWEEN 1 AND 10 AND
  "confidence" BETWEEN 1 AND 10
);

-- Six modules, one live assessment per module per batch (FR-11.1, B5).
CREATE UNIQUE INDEX "assessments_batch_module_live" ON "assessments" ("batch_id", "module_no") WHERE "archived_at" IS NULL;
ALTER TABLE "assessments" ADD CONSTRAINT "assessments_module_range" CHECK ("module_no" BETWEEN 1 AND 6);
ALTER TABLE "assessments" ADD CONSTRAINT "assessments_total_marks" CHECK ("total_marks" BETWEEN 1 AND 1000);

ALTER TABLE "submissions" ADD CONSTRAINT "submissions_version" CHECK ("version" >= 1);
ALTER TABLE "submissions" ADD CONSTRAINT "submissions_mark" CHECK ("mark" IS NULL OR "mark" >= 0);
ALTER TABLE "submissions" ADD CONSTRAINT "submissions_marked" CHECK (("mark" IS NULL) = ("marked_at" IS NULL));

ALTER TABLE "mocks" ENABLE ROW LEVEL SECURITY;
ALTER TABLE "mock_scores" ENABLE ROW LEVEL SECURITY;
ALTER TABLE "assessments" ENABLE ROW LEVEL SECURITY;
ALTER TABLE "submissions" ENABLE ROW LEVEL SECURITY;
