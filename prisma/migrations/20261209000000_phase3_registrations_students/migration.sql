
-- CreateEnum
CREATE TYPE "registration_status" AS ENUM ('new', 'approved', 'rejected');

-- CreateEnum
CREATE TYPE "enrolment_status" AS ENUM ('active', 'withdrawn');

-- CreateEnum
CREATE TYPE "payment_status" AS ENUM ('pending', 'confirmed', 'rejected');

-- CreateEnum
CREATE TYPE "payment_source" AS ENUM ('admin', 'student', 'registration');

-- CreateTable
CREATE TABLE "registrations" (
    "id" UUID NOT NULL,
    "course_id" UUID NOT NULL,
    "batch_id" UUID NOT NULL,
    "email" TEXT NOT NULL,
    "full_name" TEXT NOT NULL,
    "answers" JSONB NOT NULL,
    "draft_key" UUID NOT NULL,
    "status" "registration_status" NOT NULL DEFAULT 'new',
    "reject_reason" TEXT,
    "decided_by" UUID,
    "decided_at" TIMESTAMPTZ(3),
    "student_id" UUID,
    "ip" TEXT,
    "created_at" TIMESTAMPTZ(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updated_at" TIMESTAMPTZ(3) NOT NULL,
    "archived_at" TIMESTAMPTZ(3),

    CONSTRAINT "registrations_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "students" (
    "id" UUID NOT NULL,
    "user_id" UUID NOT NULL,
    "full_name" TEXT NOT NULL,
    "email" TEXT NOT NULL,
    "whatsapp" TEXT NOT NULL,
    "country" TEXT,
    "city" TEXT,
    "work_status" TEXT,
    "job_title" TEXT,
    "company" TEXT,
    "highest_qualification" TEXT,
    "heard_from" TEXT,
    "id_type" TEXT,
    "id_number" TEXT,
    "timezone" TEXT,
    "target_role" TEXT,
    "experience_years" INTEGER,
    "created_at" TIMESTAMPTZ(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updated_at" TIMESTAMPTZ(3) NOT NULL,
    "archived_at" TIMESTAMPTZ(3),

    CONSTRAINT "students_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "enrolments" (
    "id" UUID NOT NULL,
    "student_id" UUID NOT NULL,
    "batch_id" UUID NOT NULL,
    "fee" DECIMAL(14,2) NOT NULL,
    "currency" VARCHAR(3) NOT NULL,
    "plan" INTEGER NOT NULL,
    "discount_amount" DECIMAL(14,2) NOT NULL DEFAULT 0,
    "discount_note" TEXT,
    "mock_package" INTEGER,
    "status" "enrolment_status" NOT NULL DEFAULT 'active',
    "registration_id" UUID,
    "created_at" TIMESTAMPTZ(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updated_at" TIMESTAMPTZ(3) NOT NULL,
    "archived_at" TIMESTAMPTZ(3),

    CONSTRAINT "enrolments_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "instalments" (
    "id" UUID NOT NULL,
    "enrolment_id" UUID NOT NULL,
    "number" INTEGER NOT NULL,
    "label" TEXT NOT NULL,
    "amount" DECIMAL(14,2) NOT NULL,
    "due_date" DATE,
    "created_at" TIMESTAMPTZ(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updated_at" TIMESTAMPTZ(3) NOT NULL,
    "archived_at" TIMESTAMPTZ(3),

    CONSTRAINT "instalments_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "payments" (
    "id" UUID NOT NULL,
    "enrolment_id" UUID NOT NULL,
    "instalment_no" INTEGER,
    "amount" DECIMAL(14,2) NOT NULL,
    "currency" VARCHAR(3) NOT NULL,
    "rate_to_lkr" DECIMAL(14,6) NOT NULL,
    "amount_lkr" DECIMAL(14,2) NOT NULL,
    "applied_amount" DECIMAL(14,2) NOT NULL,
    "rate_locked_at" TIMESTAMPTZ(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "paid_on" DATE NOT NULL,
    "method" TEXT,
    "bank_name" TEXT,
    "receipt_no" TEXT,
    "status" "payment_status" NOT NULL DEFAULT 'pending',
    "source" "payment_source" NOT NULL,
    "confirmed_by" UUID,
    "confirmed_at" TIMESTAMPTZ(3),
    "review_note" TEXT,
    "created_at" TIMESTAMPTZ(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updated_at" TIMESTAMPTZ(3) NOT NULL,
    "archived_at" TIMESTAMPTZ(3),

    CONSTRAINT "payments_pkey" PRIMARY KEY ("id")
);

-- CreateIndex
CREATE UNIQUE INDEX "registrations_draft_key_key" ON "registrations"("draft_key");

-- CreateIndex
CREATE INDEX "registrations_status_created_at_idx" ON "registrations"("status", "created_at");

-- CreateIndex
CREATE INDEX "registrations_batch_id_idx" ON "registrations"("batch_id");

-- CreateIndex
CREATE UNIQUE INDEX "students_user_id_key" ON "students"("user_id");

-- CreateIndex
CREATE INDEX "students_full_name_idx" ON "students"("full_name");

-- CreateIndex
CREATE UNIQUE INDEX "enrolments_registration_id_key" ON "enrolments"("registration_id");

-- CreateIndex
CREATE INDEX "enrolments_batch_id_idx" ON "enrolments"("batch_id");

-- CreateIndex
CREATE INDEX "enrolments_student_id_idx" ON "enrolments"("student_id");

-- CreateIndex
CREATE INDEX "instalments_due_date_idx" ON "instalments"("due_date");

-- CreateIndex
CREATE INDEX "payments_enrolment_id_idx" ON "payments"("enrolment_id");

-- CreateIndex
CREATE INDEX "payments_status_paid_on_idx" ON "payments"("status", "paid_on");

-- AddForeignKey
ALTER TABLE "registrations" ADD CONSTRAINT "registrations_course_id_fkey" FOREIGN KEY ("course_id") REFERENCES "courses"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "registrations" ADD CONSTRAINT "registrations_batch_id_fkey" FOREIGN KEY ("batch_id") REFERENCES "batches"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "registrations" ADD CONSTRAINT "registrations_decided_by_fkey" FOREIGN KEY ("decided_by") REFERENCES "users"("id") ON DELETE SET NULL ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "registrations" ADD CONSTRAINT "registrations_student_id_fkey" FOREIGN KEY ("student_id") REFERENCES "students"("id") ON DELETE SET NULL ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "students" ADD CONSTRAINT "students_user_id_fkey" FOREIGN KEY ("user_id") REFERENCES "users"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "enrolments" ADD CONSTRAINT "enrolments_student_id_fkey" FOREIGN KEY ("student_id") REFERENCES "students"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "enrolments" ADD CONSTRAINT "enrolments_batch_id_fkey" FOREIGN KEY ("batch_id") REFERENCES "batches"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "instalments" ADD CONSTRAINT "instalments_enrolment_id_fkey" FOREIGN KEY ("enrolment_id") REFERENCES "enrolments"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "payments" ADD CONSTRAINT "payments_enrolment_id_fkey" FOREIGN KEY ("enrolment_id") REFERENCES "enrolments"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "payments" ADD CONSTRAINT "payments_confirmed_by_fkey" FOREIGN KEY ("confirmed_by") REFERENCES "users"("id") ON DELETE SET NULL ON UPDATE CASCADE;


-- ---------------------------------------------------------------------------
-- Hand-written constraints (NFR-5.1, NFR-5.2, NFR-5.3, FR-16.9).
-- ---------------------------------------------------------------------------

ALTER TABLE "registrations"
  ADD CONSTRAINT "registrations_email_lower" CHECK ("email" = lower("email")),
  ADD CONSTRAINT "registrations_reject_reason" CHECK ("status" <> 'rejected' OR length(btrim(coalesce("reject_reason", ''))) > 0);

-- One live registration per batch and email (FR-16.9). A rejected applicant may apply again.
CREATE UNIQUE INDEX "registrations_batch_email_live_key"
  ON "registrations" ("batch_id", lower("email"))
  WHERE "archived_at" IS NULL AND "status" <> 'rejected';

ALTER TABLE "students"
  ADD CONSTRAINT "students_email_lower" CHECK ("email" = lower("email")),
  ADD CONSTRAINT "students_experience" CHECK ("experience_years" IS NULL OR "experience_years" BETWEEN 0 AND 60);

ALTER TABLE "enrolments"
  ADD CONSTRAINT "enrolments_fee" CHECK ("fee" >= 0),
  ADD CONSTRAINT "enrolments_discount" CHECK ("discount_amount" >= 0 AND "discount_amount" <= "fee"),
  ADD CONSTRAINT "enrolments_plan" CHECK ("plan" BETWEEN 1 AND 3),
  ADD CONSTRAINT "enrolments_mock_package" CHECK ("mock_package" IS NULL OR "mock_package" BETWEEN 1 AND 3),
  ADD CONSTRAINT "enrolments_currency" CHECK ("currency" ~ '^[A-Z]{3}$');

-- A student is in a batch at most once (moving changes batch_id; records link by id).
CREATE UNIQUE INDEX "enrolments_student_batch_live_key"
  ON "enrolments" ("student_id", "batch_id") WHERE "archived_at" IS NULL;

ALTER TABLE "instalments"
  ADD CONSTRAINT "instalments_number" CHECK ("number" BETWEEN 1 AND 3),
  ADD CONSTRAINT "instalments_amount" CHECK ("amount" >= 0);

CREATE UNIQUE INDEX "instalments_enrolment_number_live_key"
  ON "instalments" ("enrolment_id", "number") WHERE "archived_at" IS NULL;

ALTER TABLE "payments"
  ADD CONSTRAINT "payments_amount" CHECK ("amount" > 0),
  ADD CONSTRAINT "payments_rate" CHECK ("rate_to_lkr" > 0),
  ADD CONSTRAINT "payments_amount_lkr" CHECK ("amount_lkr" >= 0),
  ADD CONSTRAINT "payments_applied" CHECK ("applied_amount" >= 0),
  ADD CONSTRAINT "payments_currency" CHECK ("currency" ~ '^[A-Z]{3}$'),
  ADD CONSTRAINT "payments_lkr_rate_one" CHECK ("currency" <> 'LKR' OR "rate_to_lkr" = 1),
  ADD CONSTRAINT "payments_instalment_no" CHECK ("instalment_no" IS NULL OR "instalment_no" BETWEEN 1 AND 3),
  ADD CONSTRAINT "payments_confirmed_by" CHECK ("status" <> 'confirmed' OR ("confirmed_by" IS NOT NULL AND "confirmed_at" IS NOT NULL));

-- NFR-5.2: the locked rate and LKR value of a confirmed payment cannot change
-- unless the logged admin-override action sets acl.rate_override for its transaction.
CREATE FUNCTION "payments_lock_rate"() RETURNS trigger LANGUAGE plpgsql AS $$
BEGIN
  IF OLD."status" = 'confirmed'
     AND (NEW."rate_to_lkr" IS DISTINCT FROM OLD."rate_to_lkr"
          OR NEW."amount_lkr" IS DISTINCT FROM OLD."amount_lkr"
          OR NEW."applied_amount" IS DISTINCT FROM OLD."applied_amount"
          OR NEW."amount" IS DISTINCT FROM OLD."amount"
          OR NEW."currency" IS DISTINCT FROM OLD."currency")
     AND coalesce(current_setting('acl.rate_override', true), '') <> 'on' THEN
    RAISE EXCEPTION 'The rate and amounts of a confirmed payment are locked (NFR-5.2)';
  END IF;
  RETURN NEW;
END $$;

CREATE TRIGGER "payments_lock_rate"
  BEFORE UPDATE ON "payments"
  FOR EACH ROW EXECUTE FUNCTION "payments_lock_rate"();

-- Supabase Data API stays closed.
ALTER TABLE "registrations" ENABLE ROW LEVEL SECURITY;
ALTER TABLE "students" ENABLE ROW LEVEL SECURITY;
ALTER TABLE "enrolments" ENABLE ROW LEVEL SECURITY;
ALTER TABLE "instalments" ENABLE ROW LEVEL SECURITY;
ALTER TABLE "payments" ENABLE ROW LEVEL SECURITY;
